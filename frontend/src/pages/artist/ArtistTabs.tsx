// Содержимое вкладок «Лоты», «ToS», «Отзывы» публичного профиля (экран 03, FR-PROF-02/03, FR-REV-01).
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { artistKeys, Stars } from "@/entities/artist";
import { LotGrid, LotGridSkeleton } from "@/entities/lot";
import { TosText, TosTheses, tosVersionLabel } from "@/entities/tos";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import { CATEGORY_LABEL } from "@/shared/config/labels";
import { formatDate } from "@/shared/lib/format";
import { syncServerTime } from "@/shared/lib/serverClock";
import { Button, Card, EmptyState, ErrorState, Panel, Skeleton } from "@/shared/ui";

export function ArtistLots({ username }: { username: string }) {
  const query = useInfiniteQuery({
    queryKey: ["lots", "artist", username],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const page = await unwrap(api.GET("/lots", { params: { query: { artist: username, cursor: pageParam, limit: 24 } } }));
      syncServerTime(page.server_time);
      return page;
    },
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  if (query.isPending) return <LotGridSkeleton count={4} />;
  if (query.isError) {
    return (
      <ErrorState title="Лоты не загрузились" description={query.error.message} action={<Button onClick={() => query.refetch()}>Повторить</Button>} />
    );
  }
  const lots = query.data.pages.flatMap((p) => p.items);
  if (lots.length === 0) return <EmptyState title="Сейчас нет лотов на торгах" description="Новые лоты Автора появятся здесь после модерации." />;
  return (
    <div className="flex flex-col gap-6">
      <LotGrid lots={lots} />
      {query.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
            Показать ещё
          </Button>
        </div>
      )}
    </div>
  );
}

export function ArtistTos({ username }: { username: string }) {
  const query = useQuery({
    queryKey: artistKeys.tos(username),
    queryFn: () => unwrap(api.GET("/artists/{username}/tos", { params: { path: { username } } })),
  });

  if (query.isPending) return <Skeleton className="h-60 rounded-panel" />;
  if (query.isError) {
    if (isApiError(query.error) && query.error.code === "TOS_NOT_SET") {
      return <EmptyState title="Автор ещё не заполнил условия" description="Пока условий нет, ставки на лоты Автора недоступны." />;
    }
    return <ErrorState title="Условия не загрузились" description={query.error.message} action={<Button onClick={() => query.refetch()}>Повторить</Button>} />;
  }
  const tos = query.data;
  return (
    <Panel className="flex max-w-3xl flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-text">Условия работы (ToS)</h2>
        <p className="text-caption text-text-muted">{tosVersionLabel(tos)}</p>
      </div>
      <TosTheses tos={tos} className="text-base" />
      <TosText tos={tos} />
    </Panel>
  );
}

export function ArtistReviews({ username, limit }: { username: string; limit?: number }) {
  const query = useInfiniteQuery({
    queryKey: [...artistKeys.reviews(username), limit ?? "all"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/artists/{username}/reviews", { params: { path: { username }, query: { cursor: pageParam, limit: limit ?? 20 } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-label="Загрузка отзывов">
        <Skeleton className="h-19 rounded-card" />
        <Skeleton className="h-19 rounded-card" />
      </div>
    );
  }
  if (query.isError) {
    return <ErrorState title="Отзывы не загрузились" description={query.error.message} action={<Button onClick={() => query.refetch()}>Повторить</Button>} />;
  }
  const reviews = query.data.pages.flatMap((p) => p.items);
  if (reviews.length === 0) {
    return <EmptyState title="Отзывов пока нет" description="Отзыв оставляет победитель аукциона после завершения заказа." />;
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {reviews.map((r) => (
          <li key={r.id}>
            <Card className="flex flex-col gap-2 p-4">
              <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-text">
                <Stars rating={r.rating} />
                <span>@{r.author.username}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {CATEGORY_LABEL[r.lot.category]} «{r.lot.title}»
                </span>
                <time dateTime={r.created_at} className="ml-auto text-caption font-normal text-text-muted">
                  {formatDate(r.created_at)}
                </time>
              </p>
              {r.comment && <p className="text-base text-text-muted">{r.comment}</p>}
            </Card>
          </li>
        ))}
      </ul>
      {!limit && query.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
            Показать ещё
          </Button>
        </div>
      )}
    </div>
  );
}
