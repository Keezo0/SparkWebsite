// Страница заказа — экран 08_order (FR-ORD-04…12, FR-REV-01). Доступна только участникам и Модератору,
// остальным сервер отвечает 404 (FR-ORD-09). Обновления приходят по WebSocket в комнату order:{id} —
// событие только сообщает «данные изменились», заказ перечитывается через REST (SPEC 6.4).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { orderDetailQuery, orderKeys, OrderNotFound, OrderSkeleton, orderStatusLabel } from "@/entities/order";
import { isApiError } from "@/shared/api/errors";
import type { OrderDetail } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";
import { formatDateTime } from "@/shared/lib/format";
import { useRealtimeRoom } from "@/shared/realtime/useRealtimeRoom";
import { Button, CategoryBadge, ErrorState, Notice, StatusBadge } from "@/shared/ui";
import { CancelOrderButton, DisputeSection } from "./DisputeSection";
import { OrderSidebar } from "./OrderSidebar";
import { ReviewSection } from "./ReviewSection";
import { StageSection } from "./StageSection";

export function OrderPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const paymentReturn = params.get("payment") === "return";
  const queryClient = useQueryClient();
  const query = useQuery({
    ...orderDetailQuery(id),
    // После возврата со страницы ЮKassa ждём вебхук payment.succeeded (FR-PAY-03): пока заказ не оплачен —
    // перечитываем раз в 3 секунды, на случай если WebSocket-событие потерялось.
    refetchInterval: (q) => (paymentReturn && q.state.data?.status === "AWAITING_PAYMENT" ? 3000 : false),
  });

  useRealtimeRoom(query.data ? `order:${id}` : null, {
    onEvent: () => void queryClient.invalidateQueries({ queryKey: orderKeys.all }),
    onResync: () => void queryClient.invalidateQueries({ queryKey: orderKeys.all }),
  });

  if (query.isPending) return <OrderSkeleton />;
  if (query.isError) {
    if (isApiError(query.error) && query.error.status === 404) return <OrderNotFound />;
    return (
      <ErrorState
        title="Заказ не загрузился"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }
  return <Order order={query.data} paymentReturn={paymentReturn} />;
}

function Order({ order, paymentReturn }: { order: OrderDetail; paymentReturn: boolean }) {
  useScrollToHash();
  const canCancel = order.my_role === "artist" && order.status === "IN_PROGRESS";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-display-sm font-bold text-text">
          Заказ #{order.number} · «{order.lot.title}»
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={order.lot.category} />
          <StatusBadge>{orderStatusLabel(order)}</StatusBadge>
          <Link to={routes.lot(order.lot.id)} className="text-base text-primary hover:underline">
            Страница лота
          </Link>
        </div>
      </header>

      <StatusNotice order={order} paymentReturn={paymentReturn} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <StageSection order={order} />
          <DisputeSection order={order} />
          <ReviewSection order={order} />
        </div>
        <OrderSidebar order={order}>{canCancel && <CancelOrderButton order={order} />}</OrderSidebar>
      </div>
    </div>
  );
}

function StatusNotice({ order, paymentReturn }: { order: OrderDetail; paymentReturn: boolean }) {
  switch (order.status) {
    case "AWAITING_PAYMENT":
      if (order.my_role === "buyer" && paymentReturn) {
        return (
          <Notice role="status" tone="info" title="Ждём подтверждение оплаты от ЮKassa">
            Страница обновится сама, как только платёж пройдёт.
          </Notice>
        );
      }
      return order.my_role === "buyer" ? (
        <Notice
          role="status"
          title="Заказ ждёт оплаты"
          action={
            <Button asChild>
              <Link to={routes.checkout(order.id)}>Оплатить</Link>
            </Button>
          }
        >
          Оплатите до <span className="tabular">{formatDateTime(order.payment_deadline)}</span> — иначе заказ отменится.
        </Notice>
      ) : (
        <Notice role="status" tone="info" title="Ждём оплату от Клиента">
          Срок оплаты — до <span className="tabular">{formatDateTime(order.payment_deadline)}</span>. Этапы появятся после оплаты.
        </Notice>
      );
    case "IN_PROGRESS":
      return paymentReturn && order.my_role === "buyer" ? (
        <Notice role="status" tone="info" title="Оплата прошла">
          Деньги удерживаются ЮKassa и уйдут Автору только после того, как вы утвердите результат.
        </Notice>
      ) : null;
    case "COMPLETED":
      return (
        <Notice tone="info" title="Заказ завершён">
          {order.my_role === "artist" ? "Оплата отправлена на ваш способ выплат." : "Оплата отправлена Автору."}
        </Notice>
      );
    case "CANCELLED":
      return (
        <Notice tone="info" title="Заказ отменён">
          {order.cancel_reason_type === "UNPAID" && "Оплата не поступила за 24 часа."}
          {order.cancel_reason_type === "ARTIST_CANCELLED" && (
            <>
              Автор отменил заказ, деньги возвращены Клиенту полностью.
              {order.cancel_reason && (
                <span className="mt-1 block whitespace-pre-line">Причина: {order.cancel_reason}</span>
              )}
            </>
          )}
          {order.cancel_reason_type === "DISPUTE_REFUND" && "По решению Модератора деньги возвращены Клиенту полностью."}
        </Notice>
      );
    case "DISPUTE":
      return null; // баннер спора — в DisputeSection
  }
}

/** Ссылка «Оставить отзыв» из списка заказов ведёт на #review — прокручиваем к форме, когда она появится. */
function useScrollToHash() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);
}
