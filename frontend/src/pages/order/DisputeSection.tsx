// Спор по заказу (FR-ORD-11, FR-ORD-12; DESIGN.md «Блок спора»): Клиент открывает спор, когда истёк срок
// выполнения или Автор 7 суток молчит после запроса правок. Во время спора вместо блока — баннер
// «Заказ в споре, решение до …», Автор оставляет объяснение. Решение Модератора видно обеим сторонам.
// Здесь же — отмена заказа Автором с причиной и полным возвратом (FR-ORD-08).
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { disputeAvailability, useOrderMutation } from "@/entities/order";
import { FileLink, FileUploader } from "@/features/file-upload/FileUploader";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import { checkImage, IMAGE_ACCEPT } from "@/shared/api/files";
import type { Dispute, FileRef, OrderDetail } from "@/shared/api/types";
import { applyServerErrors } from "@/shared/lib/forms";
import { formatDateTime, formatRub, plural } from "@/shared/lib/format";
import { useServerNow } from "@/shared/lib/serverClock";
import { Button, ConfirmModal, Modal, Notice, Textarea, useToast } from "@/shared/ui";

export function DisputeSection({ order }: { order: OrderDetail }) {
  const resolved = order.disputes_history.filter((d) => d.status !== "OPEN");
  return (
    <>
      {order.dispute && <OpenDispute order={order} dispute={order.dispute} />}
      {resolved.map((d) => (
        <DisputeDecisionNotice key={d.id} dispute={d} />
      ))}
      {order.my_role === "buyer" && order.status === "IN_PROGRESS" && !order.dispute && <DisputeOffer order={order} />}
    </>
  );
}

function OpenDispute({ order, dispute }: { order: OrderDetail; dispute: Dispute }) {
  return (
    <section
      aria-labelledby="dispute-heading"
      className="flex flex-col gap-4 rounded-card border border-warning-border bg-warning-bg p-5"
    >
      <h2 id="dispute-heading" className="text-lg font-semibold text-text">
        Заказ в споре, решение до <span className="tabular">{formatDateTime(dispute.resolve_deadline)}</span>
      </h2>
      <div className="flex flex-col gap-2">
        <p className="text-base text-text">
          <span className="text-text-muted">Причина Клиента: </span>
          <span className="whitespace-pre-line">{dispute.reason}</span>
        </p>
        {dispute.attachments.length > 0 && (
          <ul className="flex flex-col gap-1" aria-label="Файлы Клиента">
            {dispute.attachments.map((f) => (
              <li key={f.id}>
                <FileLink file={f} tone="text" />
              </li>
            ))}
          </ul>
        )}
      </div>
      {order.my_role === "artist" ? (
        <ArtistReplyForm order={order} dispute={dispute} />
      ) : (
        <p className="text-base text-text">
          <span className="text-text-muted">Объяснение Автора: </span>
          {dispute.artist_reply ? (
            <span className="whitespace-pre-line">{dispute.artist_reply}</span>
          ) : (
            "пока нет."
          )}
        </p>
      )}
      <p className="text-caption text-text-muted">
        Модератор изучит этапы, правки и журнал событий. Пока идёт спор, деньги остаются у ЮKassa.
      </p>
    </section>
  );
}

const replySchema = z.object({
  text: z.string().trim().min(1, "Напишите объяснение").max(2000, "Не больше 2000 символов"),
});

function ArtistReplyForm({ order, dispute }: { order: OrderDetail; dispute: Dispute }) {
  const { toast } = useToast();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<z.infer<typeof replySchema>>({
    resolver: zodResolver(replySchema),
    defaultValues: { text: dispute.artist_reply ?? "" },
  });
  const text = useWatch({ control: form.control, name: "text" });
  const reply = useOrderMutation(order.id, (body: { text: string }) =>
    unwrap(api.PUT("/orders/{orderId}/dispute/reply", { params: { path: { orderId: order.id } }, body })),
  );
  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await reply.mutateAsync(values);
      toast({ title: "Объяснение отправлено", tone: "success" });
    } catch (e) {
      setFailure(applyServerErrors(e, form.setError, { fields: ["text"] }));
    }
  });
  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
      <Textarea
        label="Ваше объяснение"
        placeholder="Что произошло с заказом — Модератор увидит это рядом с причиной Клиента"
        rows={4}
        maxLength={2000}
        showCount
        value={text}
        error={form.formState.errors.text?.message}
        {...form.register("text")}
      />
      {failure && (
        <p role="alert" className="text-base text-danger">
          {failure}
        </p>
      )}
      <Button type="submit" variant="secondary" className="self-start" loading={reply.isPending}>
        {dispute.artist_reply ? "Обновить объяснение" : "Отправить объяснение"}
      </Button>
    </form>
  );
}

function DisputeDecisionNotice({ dispute }: { dispute: Dispute }) {
  const refund = dispute.status === "RESOLVED_REFUND";
  const days = dispute.extend_days ?? 0;
  return (
    <Notice
      tone="info"
      title={
        refund
          ? "Спор решён в пользу Клиента: деньги возвращены"
          : `Спор решён в пользу Автора: срок продлён на ${days} ${plural(days, ["день", "дня", "дней"])}`
      }
    >
      <span className="whitespace-pre-line">Комментарий Модератора: {dispute.resolution_comment}</span>
    </Notice>
  );
}

function DisputeOffer({ order }: { order: OrderDetail }) {
  const now = useServerNow();
  const availability = disputeAvailability(order, now);
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-labelledby="dispute-offer-heading"
      className="flex flex-col gap-3 rounded-card border border-warning-border bg-warning-bg p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <h2 id="dispute-offer-heading" className="text-base font-semibold text-text">
          Что-то пошло не так?
        </h2>
        <p className="text-base text-text">
          Спор можно открыть, если срок выполнения прошёл или Автор 7 дней не отвечает на правки.
        </p>
        {availability.kind === "later" && (
          <p id="dispute-later" className="text-caption text-text-muted">
            Станет доступен <span className="tabular">{formatDateTime(availability.at)}</span>.
          </p>
        )}
      </div>
      <Button
        variant="secondary"
        className="shrink-0"
        disabled={availability.kind !== "available"}
        aria-describedby={availability.kind === "later" ? "dispute-later" : undefined}
        onClick={() => setOpen(true)}
      >
        Открыть спор
      </Button>
      {open && <OpenDisputeModal order={order} onClose={() => setOpen(false)} />}
    </section>
  );
}

const disputeSchema = z.object({
  reason: z.string().trim().min(1, "Опишите, что случилось").max(2000, "Не больше 2000 символов"),
  files: z.array(z.custom<FileRef>()).max(5, "Не больше 5 файлов"),
});
type DisputeValues = z.infer<typeof disputeSchema>;

function OpenDisputeModal({ order, onClose }: { order: OrderDetail; onClose: () => void }) {
  const { toast } = useToast();
  const [failure, setFailure] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false); // файл ещё грузится — отправлять рано
  const form = useForm<DisputeValues>({ resolver: zodResolver(disputeSchema), defaultValues: { reason: "", files: [] } });
  const reason = useWatch({ control: form.control, name: "reason" });
  const openDispute = useOrderMutation(order.id, (values: DisputeValues) =>
    unwrap(
      api.POST("/orders/{orderId}/dispute", {
        params: { path: { orderId: order.id } },
        body: { reason: values.reason, file_ids: values.files.map((f) => f.id) },
      }),
    ),
  );

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await openDispute.mutateAsync(values);
      toast({ title: "Спор открыт", tone: "success" });
      onClose();
    } catch (e) {
      if (isApiError(e) && e.code === "DISPUTE_NOT_AVAILABLE" && typeof e.details.available_at === "string") {
        setFailure(`Спор станет доступен ${formatDateTime(e.details.available_at)}.`);
        return;
      }
      setFailure(applyServerErrors(e, form.setError, { fields: ["reason"], fieldMap: { file_ids: "files" } }));
    }
  });

  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title="Открыть спор"
      description="Модератор решит спор в течение 48 часов: вернёт деньги или продлит срок Автору."
      footer={
        <>
          {failure && (
            <p role="alert" className="w-full text-caption text-danger">
              {failure}
            </p>
          )}
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" form="dispute-form" loading={openDispute.isPending} disabled={uploading}>
            Открыть спор
          </Button>
        </>
      }
    >
      <form id="dispute-form" noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <Textarea
          label="Причина"
          placeholder="Что пошло не так: сроки, качество, Автор не отвечает (до 2000 символов)"
          rows={5}
          maxLength={2000}
          showCount
          value={reason}
          error={form.formState.errors.reason?.message}
          {...form.register("reason")}
        />
        <Controller
          control={form.control}
          name="files"
          render={({ field, fieldState }) => (
            <FileUploader
              label="Файлы"
              hint="Скриншоты переписки или работы: до 5 изображений по 10 МБ — необязательно"
              purpose="DISPUTE_ATTACHMENT"
              onBusyChange={setUploading}
              extra={{ order_id: order.id }}
              max={5}
              accept={IMAGE_ACCEPT}
              check={(file) => checkImage(file, 10)}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              layout="list"
            />
          )}
        />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- отмена Автором (FR-ORD-08)

export function CancelOrderButton({ order }: { order: OrderDetail }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cancel = useOrderMutation(order.id, (body: { reason: string }) =>
    unwrap(api.POST("/orders/{orderId}/cancel", { params: { path: { orderId: order.id } }, body })),
  );

  async function onConfirm() {
    const text = reason.trim();
    if (!text) {
      setError("Объясните Клиенту причину отмены");
      return;
    }
    if (text.length > 2000) {
      setError("Не больше 2000 символов");
      return;
    }
    setError(null);
    try {
      await cancel.mutateAsync({ reason: text });
      setOpen(false);
      toast({ title: "Заказ отменён", description: "Клиенту вернётся полная сумма.", tone: "success" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отменить заказ");
    }
  }

  return (
    <>
      <Button variant="ghost" fullWidth onClick={() => setOpen(true)}>
        Отменить заказ
      </Button>
      <ConfirmModal
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setError(null);
        }}
        title={`Отменить заказ #${order.number}?`}
        description={`Клиенту вернётся полная сумма — ${formatRub(order.total)}. Отменить это действие нельзя.`}
        confirmLabel="Отменить заказ"
        cancelLabel="Не отменять"
        onConfirm={() => void onConfirm()}
        loading={cancel.isPending}
        error={error}
      >
        <Textarea
          label="Причина"
          placeholder="Её увидит Клиент (до 2000 символов)"
          rows={4}
          maxLength={2000}
          showCount
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
      </ConfirmModal>
    </>
  );
}
