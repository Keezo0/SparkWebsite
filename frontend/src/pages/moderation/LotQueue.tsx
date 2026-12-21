// Очередь лотов на проверке — экран 14 (FR-AUTH-04). Лоты в порядке отправки, на каждый — 24 часа.
// Модератор сверяет лот с критериями и одобряет его или отклоняет с обязательной причиной.
// Художественный уровень и цена не оцениваются — их нет среди критериев.
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, unwrap } from "@/shared/api/client";
import type { ModerationLot } from "@/shared/api/types";
import { formatDateTime, formatDuration, formatRub, formatTimeAgo } from "@/shared/lib/format";
import { useServerNow } from "@/shared/lib/serverClock";
import {
  Button,
  CategoryBadge,
  Checkbox,
  EmptyState,
  ErrorState,
  Panel,
  StatusBadge,
  Table,
  Textarea,
  useToast,
  type Column,
} from "@/shared/ui";
import { QueueItem, QueueLayout, QueueSkeleton } from "./QueueLayout";
import { lotQueueQuery, moderationKeys } from "./queues";

/** Критерии из FR-AUTH-04 — в том же порядке, что на макете. */
const LOT_CRITERIA = [
  "Превью — собственные работы автора",
  "Категория соответствует содержанию",
  "NSFW отмечен верно",
  "В описании указано, что входит в работу",
  "Контент не нарушает правила",
] as const;

export function LotQueue() {
  const query = useInfiniteQuery(lotQueueQuery());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const now = useServerNow();

  if (query.isPending) return <QueueSkeleton label="Загрузка очереди лотов" />;
  if (query.isError && query.data === undefined) {
    return (
      <ErrorState
        title="Очередь не загрузилась"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }
  const lots = query.data.pages.flatMap((p) => p.items);
  if (lots.length === 0) {
    return <EmptyState title="Очередь пуста" description="Все лоты проверены. Новые появятся здесь, как только Авторы их отправят." />;
  }
  // После решения лот уходит из очереди — открываем следующий.
  const selected = lots.find((l) => l.id === selectedId) ?? lots[0]!;

  return (
    <QueueLayout
      label="Лоты на проверке"
      queue={lots.map((lot) => {
        const left = Date.parse(lot.review_deadline) - now;
        return (
          <QueueItem
            key={lot.id}
            selected={lot.id === selected.id}
            onSelect={() => setSelectedId(lot.id)}
            image={lot.preview_url}
            title={
              <>
                «{lot.title}» <span className="font-normal text-text-muted">@{lot.artist.username}</span>
              </>
            }
            meta={
              <>
                {lot.submitted_at && `отправлен ${formatTimeAgo(lot.submitted_at, now)} · `}
                {left > 0 ? `осталось ${formatDuration(left)}` : <span className="text-danger">срок проверки истёк</span>}
              </>
            }
          />
        );
      })}
      query={query}
    >
      <LotReview key={selected.id} lot={selected} />
    </QueueLayout>
  );
}

function LotReview({ lot }: { lot: ModerationLot }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [checked, setChecked] = useState<boolean[]>(() => LOT_CRITERIA.map(() => false));
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const allChecked = checked.every(Boolean);

  const onDone = () => {
    void queryClient.invalidateQueries({ queryKey: moderationKeys.lots });
    void queryClient.invalidateQueries({ queryKey: ["lots"] }); // одобренный лот появится в каталоге
  };
  const approve = useMutation({
    mutationFn: () => unwrap(api.POST("/moderation/lots/{lotId}/approve", { params: { path: { lotId: lot.id } } })),
    onSuccess: () => {
      toast({ title: "Лот одобрен", tone: "success" });
      onDone();
    },
    onError: (e) => setFailure(e.message),
  });
  const reject = useMutation({
    mutationFn: (text: string) =>
      unwrap(api.POST("/moderation/lots/{lotId}/reject", { params: { path: { lotId: lot.id } }, body: { reason: text } })),
    onSuccess: () => {
      toast({ title: "Лот отклонён", description: "Автор увидит причину и сможет исправить лот.", tone: "success" });
      onDone();
    },
    onError: (e) => setFailure(e.message),
  });

  // Решение принято, а очередь ещё перечитывается — второе решение по тому же лоту сервер отклонит.
  const decided = approve.isSuccess || reject.isSuccess;

  function onReject() {
    if (decided) return;
    setFailure(null);
    const text = reason.trim();
    if (!text) {
      setReasonError("Укажите причину отказа — Автор увидит её и сможет исправить лот");
      return;
    }
    if (text.length > 2000) {
      setReasonError("Не больше 2000 символов");
      return;
    }
    setReasonError(null);
    reject.mutate(text);
  }

  const rows: { name: string; value: string }[] = [
    { name: "Торги", value: `${formatDateTime(lot.starts_at)} — ${formatDateTime(lot.ends_at)}` },
    { name: "Стартовая ставка / шаг", value: `${formatRub(lot.starting_bid)} / ${formatRub(lot.min_step)}` },
    { name: "Выкуп", value: lot.buyout_price ? formatRub(lot.buyout_price) : "нет" },
    { name: "Теги", value: lot.tags.length ? lot.tags.join(", ") : "—" },
  ];
  const columns: Column<{ name: string; value: string }>[] = [
    { key: "name", header: "Параметр", cell: (r) => r.name },
    { key: "value", header: "Значение", className: "tabular", cell: (r) => r.value },
  ];

  return (
    <Panel className="flex flex-col gap-5" aria-labelledby="lot-review-heading">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <CategoryBadge category={lot.category} />
          <StatusBadge>{lot.is_nsfw ? "NSFW" : "SFW"}</StatusBadge>
        </div>
        <h2 id="lot-review-heading" className="text-xl font-semibold text-text">
          {lot.title}
        </h2>
        <p className="text-base text-text-muted">
          @{lot.artist.username} · {lot.tos ? `ToS v${lot.tos.version}` : "ToS не заполнены"} · выплаты:{" "}
          {lot.artist_has_payout ? "способ привязан" : "не привязаны"}
        </p>
      </div>

      {lot.previews.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Превью">
          {lot.previews.map((src, i) => (
            <li key={`${src}-${i}`}>
              <img
                src={src}
                alt={`Превью ${i + 1}`}
                className="aspect-square w-full rounded-card border border-border bg-surface-muted object-cover"
              />
            </li>
          ))}
        </ul>
      )}

      <p className="whitespace-pre-line text-base text-text">{lot.description || "Описание не заполнено."}</p>
      <Table columns={columns} rows={rows} rowKey={(r) => r.name} caption="Параметры лота" />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-lg font-semibold text-text">Критерии</legend>
        {LOT_CRITERIA.map((c, i) => (
          <Checkbox
            key={c}
            label={c}
            checked={checked[i]}
            onCheckedChange={(v) => setChecked((prev) => prev.map((x, j) => (j === i ? v === true : x)))}
          />
        ))}
      </fieldset>

      <Textarea
        label="Причина отказа (обязательна при отклонении)"
        placeholder="Например: превью не являются работами автора"
        rows={3}
        maxLength={2000}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={reasonError ?? undefined}
      />

      {failure && (
        <p role="alert" className="text-base text-danger">
          {failure}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              setFailure(null);
              approve.mutate();
            }}
            disabled={!allChecked || reject.isPending || decided}
            loading={approve.isPending}
            aria-describedby={allChecked ? undefined : "approve-hint"}
          >
            Одобрить
          </Button>
          <Button variant="secondary" onClick={onReject} loading={reject.isPending} disabled={approve.isPending || decided}>
            Отклонить
          </Button>
        </div>
        {!allChecked && (
          <p id="approve-hint" className="text-caption text-text-muted">
            Отметьте все критерии, чтобы одобрить лот.
          </p>
        )}
      </div>
    </Panel>
  );
}
