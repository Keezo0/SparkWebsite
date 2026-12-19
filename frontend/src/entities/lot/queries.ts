// Запросы лота. Ключи устроены так, чтобы инвалидация ["lot", id] обновляла и лот, и историю ставок —
// так делает real-time (SPEC 6.4: событие лишь сообщает, что данные изменились).
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/shared/api/client";
import { syncServerTime } from "@/shared/lib/serverClock";

export const lotKeys = {
  all: (lotId: string) => ["lot", lotId] as const,
  /** Ответ зависит от того, кто смотрит (is_mine, my_tos_accepted, order_id), поэтому в ключе — пользователь. */
  detail: (lotId: string, viewerId: string | null) => ["lot", lotId, "detail", viewerId ?? "guest"] as const,
  bids: (lotId: string) => ["lot", lotId, "bids"] as const,
};

export const lotDetailQuery = (lotId: string, viewerId: string | null) =>
  queryOptions({
    queryKey: lotKeys.detail(lotId, viewerId),
    queryFn: async () => {
      const lot = await unwrap(api.GET("/lots/{lotId}", { params: { path: { lotId } } }));
      syncServerTime(lot.server_time); // таймер — от серверных часов (FR-AUC-07)
      return lot;
    },
    staleTime: 5_000,
  });

/** Мои лоты (экран 09). Инвалидация ["my-lots"] обновляет все вкладки. */
export const myLotKeys = {
  all: ["my-lots"] as const,
  list: (statuses: readonly string[]) => ["my-lots", statuses.join(",")] as const,
};
