import { useInfiniteQuery } from "@tanstack/react-query";
import { artistKeys } from "@/entities/artist";
import { NsfwGate } from "@/features/nsfw/NsfwGate";
import { api, unwrap } from "@/shared/api/client";
import type { PortfolioItem } from "@/shared/api/types";
import { Button, EmptyState, ErrorState, Skeleton } from "@/shared/ui";

/** Портфолио в masonry-сетке, 24 работы на страницу (FR-PROF-02); NSFW размыты (FR-PROF-03). */
export function PortfolioGrid({ username }: { username: string }) {
  const query = useInfiniteQuery({
    queryKey: artistKeys.portfolio(username),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/artists/{username}/portfolio", { params: { path: { username }, query: { cursor: pageParam } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  if (query.isPending) {
    return (
      <div className="columns-2 gap-4 sm:columns-3 lg:columns-4" role="status" aria-label="Загрузка портфолио">
        {[260, 340, 220, 300, 280, 240, 320, 260].map((h, i) => (
          <Skeleton key={i} className="mb-4 rounded-card" style={{ height: h }} />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <ErrorState
        title="Портфолио не загрузилось"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }

  const items = query.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <EmptyState title="Работ пока нет" description="Здесь появятся работы, когда Автор их добавит." />;

  return (
    <div className="flex flex-col gap-6">
      {/* CSS-колонки дают masonry без JS: работы разной высоты укладываются плотно. */}
      <ul className="columns-2 gap-4 sm:columns-3 lg:columns-4" aria-label="Работы">
        {items.map((item) => (
          <li key={item.id} className="mb-4 break-inside-avoid">
            <PortfolioTile item={item} />
          </li>
        ))}
      </ul>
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

function PortfolioTile({ item }: { item: PortfolioItem }) {
  const ratio = item.width && item.height ? `${item.width} / ${item.height}` : "4 / 5";
  return (
    <figure className="flex flex-col gap-1.5">
      <NsfwGate nsfw={item.is_nsfw} subject={item.title} compact className="rounded-card">
        <div className="flex items-center justify-center overflow-hidden rounded-card bg-placeholder" style={{ aspectRatio: ratio }}>
          {item.image_url ? (
            <img src={item.image_url} alt={item.title} loading="lazy" className="size-full object-cover" />
          ) : (
            <span className="px-2 text-center text-sm text-text-muted">{item.title}</span>
          )}
        </div>
      </NsfwGate>
      <figcaption className="truncate text-caption text-text-muted">{item.title}</figcaption>
    </figure>
  );
}
