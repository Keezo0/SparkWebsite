import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api, unwrap } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { plural } from "@/shared/lib/format";
import { BellIcon } from "@/shared/ui";

export const unreadCountQueryKey = ["notifications", "unread-count"] as const;

/**
 * Колокольчик: круглая кнопка 40 на surface-muted, счётчик непрочитанных primary с белой обводкой,
 * «9+» при больше 9 (DESIGN.md). Выпадающий список из 10 последних — этап Ф6 (FR-NOT-01);
 * пока клик ведёт на /notifications. Счётчик обновится по WebSocket notification_created (Ф6).
 */
export function NotificationBell() {
  const { data } = useQuery({
    queryKey: unreadCountQueryKey,
    queryFn: () => unwrap(api.GET("/notifications/unread-count")),
    refetchInterval: 60_000,
  });
  const count = data?.count ?? 0;
  const label = count > 0 ? `Уведомления: ${count} ${plural(count, ["непрочитанное", "непрочитанных", "непрочитанных"])}` : "Уведомления";

  return (
    <Link
      to={routes.notifications()}
      aria-label={label}
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-text hover:bg-border"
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
    </Link>
  );
}
