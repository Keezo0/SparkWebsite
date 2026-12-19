// Мои заказы — экран 07_orders: «Я покупаю» (Клиент) и «Я продаю» (Автор), фильтр по статусам.
// Роль и фильтр хранятся в URL (?role=artist&status=work), чтобы ссылку из уведомления можно было открыть сразу.
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { orderKeys, orderListAction, orderStatusLabel, stageShortLabel } from "@/entities/order";
import { api, unwrap } from "@/shared/api/client";
import type { OrderRole, OrderStatus, OrderSummary } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";
import { formatRub } from "@/shared/lib/format";
import {
  Button,
  CategoryBadge,
  EmptyState,
  ErrorState,
  PageTitle,
  SegmentedControl,
  Skeleton,
  StatusBadge,
  Table,
  Tabs,
  TabsContent,
  TabsList,
  type Column,
} from "@/shared/ui";

const ROLES: { value: OrderRole; label: string }[] = [
  { value: "buyer", label: "Я покупаю" },
  { value: "artist", label: "Я продаю" },
];

type StatusFilter = "all" | "awaiting" | "work" | "done" | "cancelled";

const FILTERS: { value: StatusFilter; label: string; statuses: OrderStatus[] }[] = [
  { value: "all", label: "Все", statuses: [] },
  { value: "awaiting", label: "Ждёт оплаты", statuses: ["AWAITING_PAYMENT"] },
  // Заказ в споре тоже «в работе»: деньги удержаны, решение за Модератором (openapi.yaml, GET /orders).
  { value: "work", label: "В работе", statuses: ["IN_PROGRESS", "DISPUTE"] },
  { value: "done", label: "Завершён", statuses: ["COMPLETED"] },
  { value: "cancelled", label: "Отменён", statuses: ["CANCELLED"] },
];

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const role: OrderRole = params.get("role") === "artist" ? "artist" : "buyer";
  const filter = FILTERS.find((f) => f.value === params.get("status")) ?? FILTERS[0]!;

  function update(next: { role?: OrderRole; status?: StatusFilter }) {
    const r = next.role ?? role;
    const s = next.status ?? filter.value;
    const search = new URLSearchParams();
    if (r === "artist") search.set("role", "artist");
    if (s !== "all") search.set("status", s);
    setParams(search, { replace: true });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Мои заказы</PageTitle>
      <Tabs value={role} onValueChange={(v) => update({ role: v as OrderRole })} className="flex flex-col gap-6">
        <TabsList aria-label="Мои заказы" items={ROLES} />
        <SegmentedControl<StatusFilter>
          aria-label="Статус заказа"
          value={filter.value}
          onValueChange={(v) => update({ status: v })}
          options={FILTERS.map(({ value, label }) => ({ value, label }))}
        />
        <TabsContent value={role} className="outline-none">
          <OrdersList key={`${role}:${filter.value}`} role={role} statuses={filter.statuses} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OrdersList({ role, statuses }: { role: OrderRole; statuses: OrderStatus[] }) {
  const query = useInfiniteQuery({
    queryKey: orderKeys.list(role, statuses),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/orders", {
          params: { query: { role, status: statuses.length ? statuses : undefined, cursor: pageParam } },
          querySerializer: { array: { style: "form", explode: false } },
        }),
      ),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-label="Загрузка заказов">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 rounded-card" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <ErrorState
        title="Заказы не загрузились"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }

  const orders = query.data.pages.flatMap((p) => p.items);
  if (orders.length === 0) {
    return role === "buyer" ? (
      <EmptyState
        title="Заказов нет"
        description={
          statuses.length
            ? "С таким статусом заказов нет."
            : "Выиграйте аукцион или выкупите лот — заказ появится здесь."
        }
        action={
          <Button asChild variant="secondary">
            <Link to={routes.catalog()}>В каталог</Link>
          </Button>
        }
      />
    ) : (
      <EmptyState
        title="Заказов нет"
        description={
          statuses.length ? "С таким статусом заказов нет." : "Когда ваш лот выиграют или выкупят, заказ появится здесь."
        }
        action={
          <Button asChild variant="secondary">
            <Link to={routes.myLots()}>Мои лоты</Link>
          </Button>
        }
      />
    );
  }

  const columns: Column<OrderSummary>[] = [
    {
      key: "lot",
      header: "Лот",
      hideLabelOnMobile: true,
      cell: (o) => (
        <div className="flex min-w-0 items-center gap-3">
          {o.lot.preview_url ? (
            <img src={o.lot.preview_url} alt="" className="size-10 shrink-0 rounded-input object-cover" />
          ) : (
            <span className="size-10 shrink-0 rounded-input bg-surface-muted" aria-hidden />
          )}
          <Link to={routes.order(o.id)} className="min-w-0 font-semibold text-text hover:text-primary hover:underline">
            {o.lot.title}
          </Link>
        </div>
      ),
    },
    { key: "category", header: "Категория", cell: (o) => <CategoryBadge category={o.lot.category} /> },
    { key: "status", header: "Статус", cell: (o) => <StatusBadge>{orderStatusLabel(o)}</StatusBadge> },
    { key: "stage", header: "Этап", cell: (o) => stageShortLabel(o.current_stage) },
    {
      key: "sum",
      header: "Сумма",
      className: "tabular",
      // Клиент платит ставку со сбором, Автор получает ставку без удержаний (FR-PAY-06).
      cell: (o) => formatRub(role === "buyer" ? o.total : o.amount),
    },
    { key: "action", header: "Действие", hideLabelOnMobile: true, cell: (o) => <RowAction order={o} role={role} /> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Table columns={columns} rows={orders} rowKey={(o) => o.id} caption="Заказы" />
      {query.hasNextPage && (
        <Button variant="secondary" className="self-center" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          Показать ещё
        </Button>
      )}
    </div>
  );
}

function RowAction({ order, role }: { order: OrderSummary; role: OrderRole }) {
  const label = `заказ #${order.number}`;
  switch (orderListAction(order, role)) {
    case "pay":
      return (
        <Button asChild size="sm" aria-label={`Оплатить ${label}`}>
          <Link to={routes.checkout(order.id)}>Оплатить</Link>
        </Button>
      );
    case "review":
      return (
        <Button asChild size="sm" variant="secondary" aria-label={`Оставить отзыв: ${label}`}>
          <Link to={`${routes.order(order.id)}#review`}>Оставить отзыв</Link>
        </Button>
      );
    case "open":
      return (
        <Button asChild size="sm" variant="secondary" aria-label={`Открыть ${label}`}>
          <Link to={routes.order(order.id)}>Открыть</Link>
        </Button>
      );
    case "none":
      return <span className="text-text-muted">—</span>;
  }
}
