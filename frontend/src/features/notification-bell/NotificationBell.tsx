// Колокольчик (FR-NOT-01/02, DESIGN.md): круглая кнопка 40 на surface-muted, счётчик непрочитанных primary
// с белой обводкой, «9+» при больше 9. По клику — 10 последних уведомлений и ссылка «Все уведомления».
// Клик по уведомлению открывает связанную страницу и отмечает его прочитанным. Новые уведомления приходят
// в личную комнату user:{id}: событие только сообщает «данные изменились», счётчик и список перечитываются.
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import {
  BELL_LIMIT,
  notificationKeys,
  useMarkAllNotificationsRead,
  useMarkNotificationsRead,
} from "@/entities/notification";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import type { Notification } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import { formatTimeAgo, plural } from "@/shared/lib/format";
import { useRealtimeRoom } from "@/shared/realtime/useRealtimeRoom";
import { BellIcon, Spinner } from "@/shared/ui";

export function NotificationBell() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: () => unwrap(api.GET("/notifications/unread-count")),
  });
  const count = data?.count ?? 0;
  const label =
    count > 0
      ? `Уведомления: ${count} ${plural(count, ["непрочитанное", "непрочитанных", "непрочитанных"])}`
      : "Уведомления";

  const refresh = () => void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
  useRealtimeRoom(user ? `user:${user.id}` : null, { onEvent: refresh, onResync: refresh });

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={label}
        className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-text hover:bg-border data-[state=open]:bg-border"
      >
        <BellIcon />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="tabular absolute -right-1 -top-1 flex h-4.5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-primary px-1 text-[11px] font-bold leading-none text-text-on-primary"
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className="z-50 flex max-h-[min(560px,var(--radix-dropdown-menu-content-available-height))] w-[min(380px,calc(100vw-16px))] flex-col rounded-card border border-border bg-surface shadow-popover"
        >
          <BellMenu unread={count} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const item =
  "cursor-pointer rounded-input px-3 py-2.5 outline-none data-[highlighted]:bg-surface-muted";

/** Содержимое открытого меню: грузится только когда меню открыто. */
function BellMenu({ unread }: { unread: number }) {
  const navigate = useNavigate();
  const markRead = useMarkNotificationsRead();
  const markAll = useMarkAllNotificationsRead();
  const query = useQuery({
    queryKey: notificationKeys.latest,
    queryFn: () => unwrap(api.GET("/notifications", { params: { query: { limit: BELL_LIMIT } } })),
  });

  function open(n: Notification) {
    if (!n.is_read) markRead.mutate([n.id]);
    if (n.link) navigate(n.link);
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <span className="text-base font-semibold text-text">Уведомления</span>
        {unread > 0 && (
          // Пункт меню, а не кнопка: внутри меню фокус ходит стрелками, Tab закрывает меню.
          <DropdownMenu.Item
            disabled={markAll.isPending}
            onSelect={(e) => {
              e.preventDefault(); // меню остаётся открытым — видно, что точки пропали
              markAll.mutate();
            }}
            className="cursor-pointer rounded-input px-2 py-1 text-caption font-medium text-primary outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-muted"
          >
            Отметить все прочитанными
          </DropdownMenu.Item>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {query.isPending ? (
          <div className="flex justify-center py-6" role="status" aria-label="Загрузка уведомлений">
            <Spinner />
          </div>
        ) : query.isError && query.data === undefined ? (
          <p className="px-3 py-4 text-base text-text-muted">Уведомления не загрузились. Откройте страницу уведомлений.</p>
        ) : query.data.items.length === 0 ? (
          <p className="px-3 py-4 text-base text-text-muted">Уведомлений пока нет.</p>
        ) : (
          query.data.items.map((n) => (
            <DropdownMenu.Item key={n.id} className={item} onSelect={() => open(n)}>
              <div className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-primary")}
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className={cn("text-base text-text", !n.is_read && "font-semibold")}>
                    {n.title}
                    {!n.is_read && <span className="sr-only"> (не прочитано)</span>}
                  </span>
                  <span className="line-clamp-2 text-caption text-text-muted">{n.body}</span>
                  <span className="text-caption text-text-muted">{formatTimeAgo(n.created_at)}</span>
                </div>
              </div>
            </DropdownMenu.Item>
          ))
        )}
      </div>
      <DropdownMenu.Separator className="h-px bg-border" />
      <div className="p-1.5">
        <DropdownMenu.Item
          className={cn(item, "text-center text-base font-medium text-primary")}
          onSelect={() => navigate(routes.notifications())}
        >
          Все уведомления
        </DropdownMenu.Item>
      </div>
    </>
  );
}
