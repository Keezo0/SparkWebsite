// Очередь споров — экран 16 (FR-ORD-12). Старые сверху, на решение — 48 часов. Модератор видит позиции
// сторон и историю заказа и выбирает: вернуть деньги Клиенту (REFUND, заказ отменяется) или продолжить
// заказ с продлением срока. Комментарий обязателен и виден обеим сторонам. Частичных возвратов нет.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { disputeGroundLabel, moneyStateLabel, orderDetailQuery, orderKeys } from "@/entities/order";
import { FileLink } from "@/features/file-upload/FileUploader";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import type { DisputeDecision, DisputeQueueItem } from "@/shared/api/types";
import { CATEGORY_LABEL } from "@/shared/config/labels";
import { routes } from "@/shared/config/routes";
import { formatDateTime, formatDuration, formatRub } from "@/shared/lib/format";
import { useServerNow } from "@/shared/lib/serverClock";
import {
  Button,
  CategoryBadge,
  EmptyState,
  ErrorState,
  Field,
  Panel,
  RadioGroup,
  Skeleton,
  StatusBadge,
  Table,
  Textarea,
  useToast,
  type Column,
} from "@/shared/ui";
import { QueueItem, QueueLayout, QueueSkeleton } from "./QueueLayout";
import { disputeQueueQuery, moderationKeys } from "./queues";

export function DisputeQueue() {
  const query = useInfiniteQuery(disputeQueueQuery());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const now = useServerNow();

  if (query.isPending) return <QueueSkeleton label="Загрузка очереди споров" />;
  if (query.isError && query.data === undefined) {
    return (
      <ErrorState
        title="Очередь не загрузилась"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }
  const disputes = query.data.pages.flatMap((p) => p.items);
  if (disputes.length === 0) {
    return <EmptyState title="Открытых споров нет" description="Когда Клиент откроет спор, он появится здесь." />;
  }
  const selected = disputes.find((d) => d.id === selectedId) ?? disputes[0]!;

  return (
    <QueueLayout
      label="Открытые споры"
      queue={disputes.map((d) => {
        const left = Date.parse(d.resolve_deadline) - now;
        return (
          <QueueItem
            key={d.id}
            selected={d.id === selected.id}
            onSelect={() => setSelectedId(d.id)}
            title={`Заказ #${d.order.number} · ${CATEGORY_LABEL[d.order.lot.category]}`}
            meta={
              <>
                {disputeGroundLabel(d.order)} ·{" "}
                {left > 0 ? `осталось ${formatDuration(left)}` : <span className="text-danger">срок решения истёк</span>}
              </>
            }
          />
        );
      })}
      query={query}
    >
      <DisputeReview key={selected.id} dispute={selected} />
    </QueueLayout>
  );
}

function DisputeReview({ dispute }: { dispute: DisputeQueueItem }) {
  const { order } = dispute;
  return (
    <Panel className="flex flex-col gap-6" aria-labelledby="dispute-review-heading">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <CategoryBadge category={order.lot.category} />
          <StatusBadge>Спор открыт</StatusBadge>
        </div>
        <h2 id="dispute-review-heading" className="text-xl font-semibold text-text">
          Спор по заказу #{order.number}
        </h2>
        <p className="text-base text-text-muted">
          Клиент @{order.buyer.username} · Автор @{order.artist.username} ·{" "}
          <span className="tabular">{formatRub(order.total)}</span> {moneyStateLabel(order)} · решить до{" "}
          <span className="tabular">{formatDateTime(dispute.resolve_deadline)}</span>
        </p>
        <Link to={routes.order(order.id)} className="self-start text-base text-primary hover:underline">
          Открыть заказ: этапы, правки и бриф
        </Link>
      </div>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Позиции сторон">
        <div className="flex flex-col gap-2 rounded-card bg-surface-muted p-4">
          <h3 className="text-base font-semibold text-text">Причина Клиента</h3>
          <p className="whitespace-pre-line text-base text-text">{dispute.reason}</p>
          {dispute.attachments.map((f) => (
            <FileLink key={f.id} file={f} />
          ))}
        </div>
        <div className="flex flex-col gap-2 rounded-card bg-surface-muted p-4">
          <h3 className="text-base font-semibold text-text">Объяснение Автора</h3>
          <p className="whitespace-pre-line text-base text-text">
            {dispute.artist_reply ?? <span className="text-text-muted">Автор пока не ответил.</span>}
          </p>
        </div>
      </section>

      <OrderHistory orderId={order.id} />
      <ResolveForm dispute={dispute} />
    </Panel>
  );
}

function OrderHistory({ orderId }: { orderId: string }) {
  const query = useQuery(orderDetailQuery(orderId));
  type Row = { id: string; at: string; title: string };
  const columns: Column<Row>[] = [
    { key: "at", header: "Когда", className: "tabular whitespace-nowrap", cell: (r) => formatDateTime(r.at) },
    { key: "title", header: "Событие", cell: (r) => r.title },
  ];
  return (
    <section className="flex flex-col gap-3" aria-labelledby="order-history-heading">
      <h3 id="order-history-heading" className="text-lg font-semibold text-text">
        История заказа
      </h3>
      {query.isPending ? (
        <Skeleton className="h-40 rounded-card" />
      ) : query.isError && query.data === undefined ? (
        <p className="text-base text-danger">История не загрузилась: {query.error.message}</p>
      ) : (
        <Table
          caption="История заказа"
          columns={columns}
          rowKey={(r) => r.id}
          rows={[...query.data.events]
            .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
            .map((e) => ({ id: e.id, at: e.created_at, title: e.title }))}
        />
      )}
    </section>
  );
}

function ResolveForm({ dispute }: { dispute: DisputeQueueItem }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<DisputeDecision | "">("");
  const [days, setDays] = useState("7");
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<{ decision?: string; days?: string; comment?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);

  const resolve = useMutation({
    mutationFn: (body: { decision: DisputeDecision; extend_days: number; comment: string }) =>
      unwrap(
        api.POST("/moderation/disputes/{disputeId}/resolve", { params: { path: { disputeId: dispute.id } }, body }),
      ),
    onSuccess: () => {
      toast({ title: "Решение вынесено", description: "Клиент и Автор получат уведомление.", tone: "success" });
      void queryClient.invalidateQueries({ queryKey: moderationKeys.disputes });
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
    },
    onError: (e) => {
      const fields = isApiError(e) ? e.fieldErrors : {};
      const next = { decision: fields.decision, days: fields.extend_days, comment: fields.comment };
      setErrors(next);
      // Ошибка не по этим полям (или вовсе не по полям) — показываем общее сообщение, а не молчим.
      if (!next.decision && !next.days && !next.comment) setFailure(e.message);
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Решение уже вынесено, очередь перечитывается — второй запрос сервер отклонит.
    if (resolve.isPending || resolve.isSuccess) return;
    setFailure(null);
    const next: typeof errors = {};
    const n = Number(days);
    if (!decision) next.decision = "Выберите решение";
    if (decision === "CONTINUE" && (!Number.isInteger(n) || n < 1 || n > 90)) next.days = "От 1 до 90 дней";
    if (!comment.trim()) next.comment = "Объясните решение сторонам";
    else if (comment.trim().length > 2000) next.comment = "Не больше 2000 символов";
    setErrors(next);
    if (Object.keys(next).length || !decision) return;
    resolve.mutate({
      decision,
      // В контракте у extend_days значение по умолчанию 7, поэтому поле обязательное в типах;
      // для REFUND сервер его не читает (openapi.yaml, DisputeResolveInput).
      extend_days: decision === "CONTINUE" ? n : 7,
      comment: comment.trim(),
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4 border-t border-border pt-5" aria-labelledby="resolve-heading">
      <h3 id="resolve-heading" className="text-lg font-semibold text-text">
        Решение
      </h3>
      <div className="flex flex-col gap-2">
        <RadioGroup
          aria-label="Решение"
          value={decision}
          onValueChange={(v) => setDecision(v as DisputeDecision)}
          options={[
            { value: "REFUND", label: "Вернуть деньги Клиенту (REFUND, заказ отменяется)" },
            { value: "CONTINUE", label: "Продолжить заказ и продлить срок" },
          ]}
        />
        {errors.decision && <p className="text-caption text-danger">{errors.decision}</p>}
      </div>
      {decision === "CONTINUE" && (
        <Field
          label="Продлить на, дней"
          type="number"
          inputMode="numeric"
          min={1}
          max={90}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          error={errors.days}
          containerClassName="max-w-48"
        />
      )}
      <Textarea
        label="Комментарий для сторон (обязателен)"
        placeholder="Почему принято это решение"
        rows={4}
        maxLength={2000}
        showCount
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        error={errors.comment}
      />
      {failure && (
        <p role="alert" className="text-base text-danger">
          {failure}
        </p>
      )}
      <Button type="submit" className="self-start" loading={resolve.isPending} disabled={resolve.isSuccess}>
        Вынести решение
      </Button>
    </form>
  );
}
