// Этапы заказа (экран 08): шаги-карточки и текущий этап. Клиент утверждает этап или запрашивает правки
// со счётчиком из ToS (FR-ORD-06), Автор загружает файл этапа (FR-ORD-05). Автоутверждение через 7 суток
// после загрузки (FR-ORD-07) показывается обратным отсчётом по серверным часам.
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { activeStage, artistCanUpload, buyerStageActions, isHandover, useOrderMutation } from "@/entities/order";
import { FileLink, FileUploader } from "@/features/file-upload/FileUploader";
import { api, unwrap } from "@/shared/api/client";
import { checkImage, checkStageFile, FINAL_STAGE_ACCEPT, IMAGE_ACCEPT, isImageRef } from "@/shared/api/files";
import type { FileRef, OrderDetail, Stage } from "@/shared/api/types";
import { STAGE_STATUS_LABEL } from "@/shared/config/labels";
import { cn } from "@/shared/lib/cn";
import { applyServerErrors } from "@/shared/lib/forms";
import { formatDateTime, formatDuration } from "@/shared/lib/format";
import { useCountdown } from "@/shared/lib/serverClock";
import { Button, ConfirmModal, Panel, Textarea, useToast } from "@/shared/ui";

export function StageSection({ order }: { order: OrderDetail }) {
  const stages = [...order.stages].sort((a, b) => a.stage_order - b.stage_order);
  if (stages.length === 0) return null; // этапы появляются после оплаты (FR-ORD-04)
  const current = activeStage(stages) ?? stages[stages.length - 1]!;

  return (
    <section aria-labelledby="stages-heading" className="flex flex-col gap-4">
      <h2 id="stages-heading" className="sr-only">
        Этапы
      </h2>
      <ol className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
        {stages.map((s) => {
          const isCurrent = s.id === current.id && s.status !== "APPROVED";
          return (
            <li
              key={s.id}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "flex flex-col gap-1 rounded-card border p-4",
                s.status === "APPROVED"
                  ? "border-border bg-surface-muted"
                  : isCurrent
                    ? "border-accent bg-surface"
                    : "border-border bg-surface",
              )}
            >
              <span className="text-base font-semibold text-text">
                {s.stage_order}. {s.title}
              </span>
              <span className="text-caption text-text-muted">{STAGE_STATUS_LABEL[s.status]}</span>
            </li>
          );
        })}
      </ol>
      <CurrentStage key={`${current.id}:${current.status}:${current.version}`} order={order} stage={current} />
    </section>
  );
}

function CurrentStage({ order, stage }: { order: OrderDetail; stage: Stage }) {
  const lastRevision = stage.revisions[stage.revisions.length - 1];
  return (
    <Panel className="flex flex-col gap-5">
      <h3 className="text-xl font-semibold text-text">
        Этап «{stage.title}»{stage.version > 0 && ` · версия ${stage.version}`}
      </h3>

      {stage.file ? (
        <div className="flex flex-col gap-3">
          {isImageRef(stage.file) && (
            <img
              src={stage.file.url}
              alt={stage.file.original_name}
              className="max-h-[480px] w-full rounded-card border border-border bg-surface-muted object-contain"
            />
          )}
          <FileLink file={stage.file} />
          {stage.note && (
            <p className="whitespace-pre-line text-base text-text">
              <span className="text-text-muted">Заметка Автора: </span>
              {stage.note}
            </p>
          )}
        </div>
      ) : (
        <p className="text-base text-text-muted">
          {order.my_role === "artist" ? "Загрузите файл этапа, когда он будет готов." : "Автор ещё не загрузил файл этапа."}
        </p>
      )}

      {stage.status === "REVISION_REQUESTED" && lastRevision && (
        <div className="flex flex-col gap-2 rounded-card border border-warning-border bg-warning-bg p-4">
          <p className="text-base font-semibold text-text">Клиент запросил правки · {formatDateTime(lastRevision.created_at)}</p>
          <p className="whitespace-pre-line text-base text-text">{lastRevision.comment}</p>
          {lastRevision.attachment && <FileLink file={lastRevision.attachment} tone="text" />}
        </div>
      )}

      {order.status === "DISPUTE" && (
        <p className="text-base text-text-muted">
          Пока идёт спор, загрузка этапов и автоутверждение приостановлены.
        </p>
      )}

      {order.my_role === "buyer" && <BuyerActions order={order} stage={stage} />}
      {order.my_role === "artist" && <ArtistActions order={order} stage={stage} />}
    </Panel>
  );
}

function AutoApprove({ stage }: { stage: Stage }) {
  const left = useCountdown(stage.auto_approve_at);
  if (left === null) return null;
  return (
    <p className="text-caption text-text-muted">
      Автоутверждение через <span className="tabular">{formatDuration(left)}</span>
    </p>
  );
}

// ---------------------------------------------------------------- Клиент

function BuyerActions({ order, stage }: { order: OrderDetail; stage: Stage }) {
  const { toast } = useToast();
  const actions = buyerStageActions(order, stage);
  const handover = isHandover(order);
  const [revising, setRevising] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const approve = useOrderMutation(order.id, () =>
    unwrap(
      api.POST("/orders/{orderId}/stages/{stageId}/approve", {
        params: { path: { orderId: order.id, stageId: stage.id } },
      }),
    ),
  );

  if (order.status === "IN_PROGRESS" && (stage.status === "PENDING" || stage.status === "REVISION_REQUESTED")) {
    return <p className="text-base text-text-muted">Автор работает над этапом — вы получите уведомление, когда он загрузит файл.</p>;
  }
  if (!actions.canApprove) return null;

  const approveLabel = handover ? "Подтвердить получение" : "Утвердить этап";
  // Последний этап завершает заказ и отправляет деньги Автору — это нельзя отменить, поэтому переспрашиваем.
  const needsConfirm = stage.is_final;

  async function doApprove() {
    setFailure(null);
    try {
      await approve.mutateAsync();
      setConfirming(false);
      toast({ title: handover ? "Получение подтверждено" : "Этап утверждён", tone: "success" });
    } catch (e) {
      setConfirming(false);
      setFailure(e instanceof Error ? e.message : "Не удалось утвердить этап");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => (needsConfirm ? setConfirming(true) : void doApprove())} loading={approve.isPending && !confirming}>
          {approveLabel}
        </Button>
        {actions.showRevisions && (
          <Button
            variant="secondary"
            disabled={!actions.canRequestRevisions}
            aria-expanded={revising}
            aria-controls="revision-form"
            aria-describedby={actions.canRequestRevisions ? undefined : "revisions-limit"}
            onClick={() => setRevising((v) => !v)}
          >
            Запросить правки (осталось {actions.revisionsLeft} из {stage.revisions_limit})
          </Button>
        )}
      </div>
      {actions.showRevisions && !actions.canRequestRevisions && (
        <p id="revisions-limit" className="text-caption text-text-muted">
          Лимит правок по ToS исчерпан — утвердите этап или откройте спор, если работа не соответствует брифу.
        </p>
      )}
      <AutoApprove stage={stage} />
      {failure && (
        <p role="alert" className="text-base text-danger">
          {failure}
        </p>
      )}
      {revising && actions.canRequestRevisions && (
        <RevisionForm order={order} stage={stage} onDone={() => setRevising(false)} />
      )}
      <ConfirmModal
        open={confirming}
        onOpenChange={setConfirming}
        title={handover ? "Подтвердить получение?" : `Утвердить «${stage.title}»?`}
        description="Заказ завершится, а деньги уйдут Автору. Отменить это действие нельзя."
        confirmLabel={approveLabel}
        onConfirm={() => void doApprove()}
        loading={approve.isPending}
      />
    </div>
  );
}

const revisionSchema = z.object({
  comment: z.string().trim().min(1, "Опишите, что исправить").max(2000, "Не больше 2000 символов"),
  attachment: z.array(z.custom<FileRef>()).max(1),
});
type RevisionValues = z.infer<typeof revisionSchema>;

function RevisionForm({ order, stage, onDone }: { order: OrderDetail; stage: Stage; onDone: () => void }) {
  const { toast } = useToast();
  const [failure, setFailure] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false); // файл ещё грузится — отправлять рано
  const form = useForm<RevisionValues>({
    resolver: zodResolver(revisionSchema),
    defaultValues: { comment: "", attachment: [] },
  });
  const comment = useWatch({ control: form.control, name: "comment" });
  const request = useOrderMutation(order.id, (values: RevisionValues) =>
    unwrap(
      api.POST("/orders/{orderId}/stages/{stageId}/revisions", {
        params: { path: { orderId: order.id, stageId: stage.id } },
        body: { comment: values.comment, attachment_file_id: values.attachment[0]?.id },
      }),
    ),
  );

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await request.mutateAsync(values);
      toast({ title: "Правки запрошены", tone: "success" });
      onDone();
    } catch (e) {
      setFailure(applyServerErrors(e, form.setError, { fields: ["comment"], fieldMap: { attachment_file_id: "attachment" } }));
    }
  });

  return (
    <form
      id="revision-form"
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="revision-heading"
      className="flex flex-col gap-4 border-t border-border pt-5"
    >
      <h4 id="revision-heading" className="text-lg font-semibold text-text">
        Запрос правок
      </h4>
      <Textarea
        label="Комментарий"
        placeholder="Что исправить (до 2000 символов)"
        rows={4}
        maxLength={2000}
        showCount
        value={comment}
        error={form.formState.errors.comment?.message}
        {...form.register("comment")}
      />
      <Controller
        control={form.control}
        name="attachment"
        render={({ field, fieldState }) => (
          <FileUploader
            label="Вложение-референс"
            hint="Изображение до 10 МБ — необязательно"
            purpose="REVISION_ATTACHMENT"
            onBusyChange={setUploading}
            extra={{ order_id: order.id, stage_id: stage.id }}
            max={1}
            accept={IMAGE_ACCEPT}
            check={(file) => checkImage(file, 10)}
            value={field.value}
            onChange={field.onChange}
            error={fieldState.error?.message}
            layout="list"
          />
        )}
      />
      {failure && (
        <p role="alert" className="text-base text-danger">
          {failure}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={request.isPending} disabled={uploading}>
          Отправить правки
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Отмена
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Автор

const submitSchema = z.object({
  file: z.array(z.custom<FileRef>()).min(1, "Загрузите файл этапа").max(1),
  note: z.string().trim().max(2000, "Не больше 2000 символов"),
});
type SubmitValues = z.infer<typeof submitSchema>;

function ArtistActions({ order, stage }: { order: OrderDetail; stage: Stage }) {
  if (order.status === "IN_PROGRESS" && stage.status === "SUBMITTED") {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-base text-text">Этап на проверке у Клиента.</p>
        <AutoApprove stage={stage} />
      </div>
    );
  }
  if (!artistCanUpload(order, stage)) return null;
  return <StageUploadForm order={order} stage={stage} />;
}

function StageUploadForm({ order, stage }: { order: OrderDetail; stage: Stage }) {
  const { toast } = useToast();
  const [failure, setFailure] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false); // файл ещё грузится — отправлять рано
  const form = useForm<SubmitValues>({
    resolver: zodResolver(submitSchema),
    defaultValues: { file: [], note: "" },
  });
  const note = useWatch({ control: form.control, name: "note" });
  const submit = useOrderMutation(order.id, (values: SubmitValues) =>
    unwrap(
      api.POST("/orders/{orderId}/stages/{stageId}/submit", {
        params: { path: { orderId: order.id, stageId: stage.id } },
        body: { file_id: values.file[0]!.id, note: values.note || undefined },
      }),
    ),
  );
  const revision = stage.status === "REVISION_REQUESTED";
  const label = revision ? "Загрузить исправленную версию" : "Загрузить этап";

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await submit.mutateAsync(values);
      toast({ title: "Этап загружен", tone: "success" });
    } catch (e) {
      setFailure(applyServerErrors(e, form.setError, { fields: ["note"], fieldMap: { file_id: "file" } }));
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4 border-t border-border pt-5" aria-label={label}>
      <Controller
        control={form.control}
        name="file"
        render={({ field, fieldState }) => (
          <FileUploader
            label="Файл этапа"
            hint={
              stage.is_final
                ? "JPG, PNG или WebP до 20 МБ, а также ZIP или PSD до 100 МБ"
                : "JPG, PNG или WebP до 20 МБ"
            }
            purpose="STAGE_FILE"
            onBusyChange={setUploading}
            extra={{ order_id: order.id, stage_id: stage.id }}
            max={1}
            accept={stage.is_final ? FINAL_STAGE_ACCEPT : IMAGE_ACCEPT}
            check={(file) => checkStageFile(file, stage.is_final)}
            value={field.value}
            onChange={field.onChange}
            error={fieldState.error?.message}
            layout="list"
          />
        )}
      />
      <Textarea
        label="Заметка для Клиента"
        placeholder={revision ? "Что исправлено" : "Что важно знать об этом этапе"}
        rows={3}
        maxLength={2000}
        showCount
        value={note}
        error={form.formState.errors.note?.message}
        {...form.register("note")}
      />
      {failure && (
        <p role="alert" className="text-base text-danger">
          {failure}
        </p>
      )}
      <Button type="submit" className="self-start" loading={submit.isPending} disabled={uploading}>
        {label}
      </Button>
    </form>
  );
}
