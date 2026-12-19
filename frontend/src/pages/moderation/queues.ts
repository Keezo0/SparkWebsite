// Очереди Модератора: лоты на проверке (FR-AUTH-04) и открытые споры (FR-ORD-12). Один и тот же
// запрос читают вкладки (счётчик «Лоты (7)») и список очереди.
import { infiniteQueryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/shared/api/client";

export const moderationKeys = {
  all: ["moderation"] as const,
  lots: ["moderation", "lots"] as const,
  disputes: ["moderation", "disputes"] as const,
};

export const lotQueueQuery = () =>
  infiniteQueryOptions({
    queryKey: moderationKeys.lots,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/moderation/lots", { params: { query: { cursor: pageParam } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

export const disputeQueueQuery = () =>
  infiniteQueryOptions({
    queryKey: moderationKeys.disputes,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/moderation/disputes", { params: { query: { cursor: pageParam } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
