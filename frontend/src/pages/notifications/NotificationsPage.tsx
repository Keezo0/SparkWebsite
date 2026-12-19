// Уведомления — экран 15_notifications (FR-NOT-01, FR-NOT-05): все уведомления по 20 на страницу, вкладка
// «Непрочитанные», «Отметить все прочитанными», переход по кнопке отмечает уведомление прочитанным.
// Внизу — переключатель писем: письма о деньгах приходят всегда.
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  notificationActionLabel,
  notificationKeys,
  useMarkAllNotificationsRead,
  useMarkNotificationsRead,
} from "@/entities/notification";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import type { Notification } from "@/shared/api/types";
import { cn } from "@/shared/lib/cn";
import { formatTimeAgo } from "@/shared/lib/format";
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  PageTitle,
  Panel,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  useToast,
} from "@/shared/ui";

type Tab = "all" | "unread";

export function NotificationsPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "unread" ? "unread" : "all";
  const markAll = useMarkAllNotificationsRead();
  const unread = useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: () => unwrap(api.GET("/notifications/unread-count")),
  });
  const unreadCount = unread.data?.count ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Уведомления</PageTitle>
        <Button
          variant="secondary"
          onClick={() => markAll.mutate()}
          loading={markAll.isPending}
          disabled={unreadCount === 0}
        >
          Отметить все прочитанными
        </Button>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) => setParams(v === "unread" ? { tab: "unread" } : {}, { replace: true })}
        className="flex flex-col gap-4"
      >
        <TabsList
          aria-label="Уведомления"
          items={[
            { value: "all", label: "Все" },
            { value: "unread", label: unreadCount > 0 ? `Непрочитанные (${unreadCount})` : "Непрочитанные" },
          ]}
        />
        <TabsContent value={tab} className="outline-none">
          <NotificationList key={tab} unreadOnly={tab === "unread"} />
        </TabsContent>
      </Tabs>
      <EmailSettings />
    </div>
  );
}

function NotificationList({ unreadOnly }: { unreadOnly: boolean }) {
  const navigate = useNavigate();
  const markRead = useMarkNotificationsRead();
  const query = useInfiniteQuery({
    queryKey: notificationKeys.list(unreadOnly),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/notifications", { params: { query: { unread_only: unreadOnly || undefined, cursor: pageParam } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-label="Загрузка уведомлений">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-card" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <ErrorState
        title="Уведомления не загрузились"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }
  const items = query.data.pages.flatMap((p) => p.items);
  if (items.length === 0) {
    return (
      <EmptyState
        title={unreadOnly ? "Всё прочитано" : "Уведомлений пока нет"}
        description={
          unreadOnly
            ? "Новые уведомления появятся здесь сразу, без перезагрузки страницы."
            : "Здесь появятся ставки, победы в торгах, этапы заказов и решения Модератора."
        }
      />
    );
  }

  function open(n: Notification) {
    if (!n.is_read) markRead.mutate([n.id]);
    if (n.link) navigate(n.link);
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3" aria-label="Список уведомлений">
        {items.map((n) => (
          <li key={n.id}>
            <Card
              className={cn(
                "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
                !n.is_read && "border-primary",
              )}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={cn("mt-2 size-2 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-primary")}
                />
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className={cn("text-base text-text", !n.is_read && "font-semibold")}>{n.title}</span>
                    {!n.is_read && <span className="sr-only">не прочитано</span>}
                    <time dateTime={n.created_at} className="text-caption text-text-muted">
                      {formatTimeAgo(n.created_at)}
                    </time>
                  </p>
                  <p className="text-base text-text">{n.body}</p>
                </div>
              </div>
              {n.link ? (
                <Button size="sm" variant="secondary" className="shrink-0 self-start sm:self-center" onClick={() => open(n)}>
                  {notificationActionLabel(n)}
                </Button>
              ) : (
                !n.is_read && (
                  <Button size="sm" variant="ghost" className="shrink-0 self-start sm:self-center" onClick={() => open(n)}>
                    Прочитано
                  </Button>
                )
              )}
            </Card>
          </li>
        ))}
      </ul>
      {query.hasNextPage && (
        <Button
          variant="secondary"
          className="self-center"
          loading={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          Показать ещё
        </Button>
      )}
    </div>
  );
}

function EmailSettings() {
  const { user, setUser } = useSession();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  async function toggle(next: boolean) {
    setSaving(true);
    try {
      const me = await unwrap(api.PATCH("/me", { body: { email_notifications: next } }));
      setUser(me);
      toast({ title: next ? "Письма включены" : "Письма отключены", tone: "success" });
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : "Не удалось сохранить настройку", tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-text">Письма</h2>
      <Checkbox
        label="Дублировать важные уведомления на почту"
        description="Письма об оплате, возврате и выплате приходят всегда."
        checked={user.email_notifications}
        disabled={saving}
        onCheckedChange={(v) => void toggle(v === true)}
      />
    </Panel>
  );
}
