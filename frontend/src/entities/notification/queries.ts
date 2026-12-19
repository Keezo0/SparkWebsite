// Уведомления (FR-NOT-01/02). Источник истины — REST; событие notification_created в комнате user:{id}
// только сообщает, что пора перечитать счётчик и списки (SPEC 6.4).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/shared/api/client";
import type { Notification } from "@/shared/api/types";
import { NOTIFICATION_ACTION_LABEL } from "@/shared/config/labels";

export const notificationKeys = {
  all: ["notifications"] as const,
  unreadCount: ["notifications", "unread-count"] as const,
  /** Выпадающий список колокольчика — 10 последних. */
  latest: ["notifications", "latest"] as const,
  list: (unreadOnly: boolean) => ["notifications", "list", unreadOnly ? "unread" : "all"] as const,
};

/** Сколько последних уведомлений показывает колокольчик (FR-NOT-01). */
export const BELL_LIMIT = 10;

/** Подпись кнопки перехода: «Перейти к лоту», «Оплатить», «Открыть заказ»; по умолчанию — «Открыть». */
export function notificationActionLabel(n: Pick<Notification, "type">): string {
  return NOTIFICATION_ACTION_LABEL[n.type] ?? "Открыть";
}

/** Отметить прочитанными (клик по уведомлению открывает страницу и отмечает его — FR-NOT-01). */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => unwrap(api.POST("/notifications/read", { body: { ids } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/notifications/read-all")),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}
