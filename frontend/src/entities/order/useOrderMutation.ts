// Действие над заказом: каждый эндпоинт отвечает свежим OrderDetail — кладём его в кэш страницы заказа
// и обновляем списки «Мои заказы» (статус и этап в строке могли измениться).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { OrderDetail } from "@/shared/api/types";
import { syncServerTime } from "@/shared/lib/serverClock";
import { orderKeys } from "./queries";

export function useOrderMutation<V = void>(orderId: string, mutationFn: (variables: V) => Promise<OrderDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (order) => {
      syncServerTime(order.server_time);
      queryClient.setQueryData(orderKeys.detail(orderId), order);
      void queryClient.invalidateQueries({ queryKey: [...orderKeys.all, "list"] });
    },
  });
}
