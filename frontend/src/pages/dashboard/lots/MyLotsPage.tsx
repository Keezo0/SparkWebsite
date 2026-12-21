// Мои лоты (экран 09_my_lots): лоты Автора по статусам, причина отказа, отправка черновика на модерацию,
// отмена лота без ставок (FR-LOT-03, FR-AUTH-03, FR-AUTH-04). Вкладка хранится в URL (?tab=).
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { lotKeys, myLotKeys } from "@/entities/lot";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import type { LotStatus, MyLot } from "@/shared/api/types";
import { LOT_STATUS_LABEL } from "@/shared/config/labels";
import { routes } from "@/shared/config/routes";
import { formatDateTime } from "@/shared/lib/format";
import {
  Button,
  CategoryBadge,
  type Column,
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadMore,
  Notice,
  PageTitle,
  Skeleton,
  StatusBadge,
  Table,
  Tabs,
  TabsContent,
  TabsList,
  useToast,
} from "@/shared/ui";
import { isBeforeAuction, myLotAction } from "./myLotAction";

const TABS: { value: string; label: string; statuses: LotStatus[]; empty: string }[] = [
  { value: "all", label: "Все", statuses: [], empty: "Здесь появятся ваши лоты — от черновиков до завершённых торгов." },
  { value: "drafts", label: "Черновики", statuses: ["DRAFT"], empty: "Черновиков нет. Сохранённый, но не отправленный лот появится здесь." },
  { value: "review", label: "На проверке", statuses: ["PENDING_REVIEW"], empty: "Нет лотов на проверке. Модератор отвечает в течение 24 часов." },
  { value: "rejected", label: "Отклонены", statuses: ["REJECTED"], empty: "Отклонённых лотов нет." },
  { value: "live", label: "Идут", statuses: ["SCHEDULED", "ACTIVE"], empty: "Сейчас торги не идут. Одобренные лоты появятся здесь." },
  {
    value: "finished",
    label: "Завершены",
    statuses: ["FINISHED", "BOUGHT_OUT", "CANCELLED"],
    empty: "Завершённых лотов пока нет.",
  },
];

export function MyLotsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("tab")) ?? TABS[0]!;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Мои лоты</PageTitle>
        <Button asChild>
          <Link to={routes.newLot()}>Создать лот</Link>
        </Button>
      </div>
      <Tabs
        value={tab.value}
        onValueChange={(v) => setParams(v === "all" ? {} : { tab: v }, { replace: true })}
        className="flex flex-col gap-6"
      >
        <TabsList aria-label="Статус лотов" items={TABS.map(({ value, label }) => ({ value, label }))} />
        <TabsContent value={tab.value} className="outline-none">
          <LotsList key={tab.value} statuses={tab.statuses} empty={tab.empty} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function LotsList({ statuses, empty }: { statuses: LotStatus[]; empty: string }) {
  const query = useInfiniteQuery({
    queryKey: myLotKeys.list(statuses),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/me/lots", {
          params: { query: { status: statuses.length ? statuses : undefined, cursor: pageParam } },
          querySerializer: { array: { style: "form", explode: false } },
        }),
      ),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
  const [cancelling, setCancelling] = useState<MyLot | null>(null);

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-label="Загрузка лотов">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 rounded-card" />
        ))}
      </div>
    );
  }
  if (query.isError && query.data === undefined) {
    return (
      <ErrorState
        title="Лоты не загрузились"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }

  const lots = query.data.pages.flatMap((p) => p.items);
  if (lots.length === 0) {
    return (
      <EmptyState
        title="Лотов нет"
        description={empty}
        action={
          <Button asChild variant="secondary">
            <Link to={routes.newLot()}>Создать лот</Link>
          </Button>
        }
      />
    );
  }

  const rejected = lots.filter((l) => l.status === "REJECTED" && l.rejection_reason);
  const columns: Column<MyLot>[] = [
    {
      key: "title",
      header: "Лот",
      hideLabelOnMobile: true,
      cell: (lot) => (
        <Link
          to={lot.status === "DRAFT" || lot.status === "REJECTED" ? routes.editLot(lot.id) : routes.lot(lot.id)}
          className="font-semibold text-text hover:text-primary hover:underline"
        >
          {lot.title}
        </Link>
      ),
    },
    { key: "category", header: "Категория", cell: (lot) => <CategoryBadge category={lot.category} /> },
    { key: "status", header: "Статус", cell: (lot) => <StatusBadge>{LOT_STATUS_LABEL[lot.status]}</StatusBadge> },
    {
      key: "bids",
      header: "Ставок",
      className: "tabular",
      cell: (lot) => (isBeforeAuction(lot) ? "—" : lot.bids_count),
    },
    {
      key: "ends",
      header: "Окончание",
      className: "tabular",
      cell: (lot) => (isBeforeAuction(lot) ? "—" : formatDateTime(lot.ends_at)),
    },
    {
      key: "action",
      header: "Действие",
      hideLabelOnMobile: true,
      cell: (lot) => <LotActionCell lot={lot} onCancel={() => setCancelling(lot)} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Table caption="Мои лоты" columns={columns} rows={lots} rowKey={(l) => l.id} />
      <LoadMore query={query} />
      {rejected.map((lot) => (
        <Notice
          key={lot.id}
          title={`«${lot.title}» отклонён Модератором`}
          action={
            <Button asChild variant="secondary" size="sm">
              <Link to={routes.editLot(lot.id)}>Исправить</Link>
            </Button>
          }
        >
          Причина: {lot.rejection_reason} Исправьте лот и отправьте снова.
        </Notice>
      ))}
      <CancelLotModal lot={cancelling} onClose={() => setCancelling(null)} />
    </div>
  );
}

function LotActionCell({ lot, onCancel }: { lot: MyLot; onCancel: () => void }) {
  const action = myLotAction(lot);
  switch (action.kind) {
    case "submit":
      return <SubmitDraftButton lot={lot} />;
    case "fix":
      return (
        <Button asChild variant="secondary" size="sm">
          <Link to={routes.editLot(lot.id)}>Исправить</Link>
        </Button>
      );
    case "waiting":
      return <span className="text-caption text-text-muted">ждёт модератора</span>;
    case "cancel":
      return (
        <Button variant="secondary" size="sm" onClick={onCancel} aria-label={`Отменить лот «${lot.title}»`}>
          Отменить
        </Button>
      );
    case "order":
      return (
        <Button asChild variant="secondary" size="sm">
          <Link to={routes.order(action.orderId)}>К заказу</Link>
        </Button>
      );
    case "none":
      return <span className="text-text-muted">—</span>;
  }
}

/** FR-AUTH-03: без ToS и способа выплат кнопка недоступна и объясняет почему. */
function SubmitDraftButton({ lot }: { lot: MyLot }) {
  const { user } = useSession();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const submit = useMutation({
    mutationFn: () => unwrap(api.POST("/lots/{lotId}/submit", { params: { path: { lotId: lot.id } } })),
    onSuccess: () => {
      toast({ title: "Лот отправлен на модерацию", description: "Модератор проверит его в течение 24 часов.", tone: "success" });
      void queryClient.invalidateQueries({ queryKey: myLotKeys.all });
      void queryClient.invalidateQueries({ queryKey: lotKeys.all(lot.id) });
    },
    onError: (e) =>
      toast({
        title: "Лот не отправлен",
        description:
          isApiError(e) && e.code === "VALIDATION_ERROR" ? "Лот заполнен не полностью — откройте его и заполните поля." : e.message,
        tone: "error",
      }),
  });
  const missing = !user?.has_tos ? "Сначала заполните ToS" : !user.payout_method ? "Сначала привяжите способ выплат" : null;
  return (
    <Button
      size="sm"
      loading={submit.isPending}
      disabled={Boolean(missing)}
      disabledReason={missing}
      onClick={() => submit.mutate()}
      aria-label={`Отправить на модерацию «${lot.title}»`}
    >
      Отправить на модерацию
    </Button>
  );
}

function CancelLotModal({ lot, onClose }: { lot: MyLot | null; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: (lotId: string) => unwrap(api.POST("/lots/{lotId}/cancel", { params: { path: { lotId } } })),
    onSuccess: (_, lotId) => {
      toast({ title: "Лот отменён", tone: "success" });
      void queryClient.invalidateQueries({ queryKey: myLotKeys.all });
      // Отменённый лот пропадает из каталога и профиля, а его страница показывает «Лот снят с торгов».
      void queryClient.invalidateQueries({ queryKey: lotKeys.all(lotId) });
      void queryClient.invalidateQueries({ queryKey: ["lots"] });
      onClose();
    },
  });
  return (
    <ConfirmModal
      open={lot !== null}
      onOpenChange={(open) => {
        if (!open) {
          cancel.reset();
          onClose();
        }
      }}
      title={lot ? `Отменить лот «${lot.title}»?` : ""}
      description="Лот снимется с торгов и пропадёт из каталога. Вернуть его нельзя — только создать заново."
      confirmLabel="Отменить лот"
      cancelLabel="Не отменять"
      loading={cancel.isPending}
      error={cancel.error?.message}
      onConfirm={() => lot && cancel.mutate(lot.id)}
    />
  );
}

