// Запросы заказов. Инвалидация ["orders"] обновляет и списки, и открытые заказы — так делает real-time
// (комната order:{id}, SPEC 6.4) и любое действие над заказом.
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/shared/api/client";
import type { OrderRole, OrderStatus } from "@/shared/api/types";
import { syncServerTime } from "@/shared/lib/serverClock";

export const orderKeys = {
  all: ["orders"] as const,
  list: (role: OrderRole, status: readonly OrderStatus[]) => ["orders", "list", role, status.join(",")] as const,
  detail: (orderId: string) => ["orders", "detail", orderId] as const,
};

export const orderDetailQuery = (orderId: string) =>
  queryOptions({
    queryKey: orderKeys.detail(orderId),
    queryFn: async () => {
      const order = await unwrap(api.GET("/orders/{orderId}", { params: { path: { orderId } } }));
      syncServerTime(order.server_time); // дедлайны оплаты и автоутверждения — по серверным часам
      return order;
    },
  });
