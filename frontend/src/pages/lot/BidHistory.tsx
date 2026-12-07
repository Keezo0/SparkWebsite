import { useInfiniteQuery } from "@tanstack/react-query";
import { lotKeys } from "@/entities/lot";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import type { Bid } from "@/shared/api/types";
import { formatRelativeDateTime, formatRub } from "@/shared/lib/format";
import { Button, EmptyState, ErrorState, Skeleton, Table, type Column } from "@/shared/ui";

/** История ставок, новые сверху (FR-LOT-04, GET /lots/{id}/bids). Видна и гостям. */
export function BidHistory({ lotId, canBid }: { lotId: string; canBid: boolean }) {
  const { user } = useSession();
  const query = useInfiniteQuery({
    queryKey: lotKeys.bids(lotId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/lots/{lotId}/bids", { params: { path: { lotId }, query: { cursor: pageParam, limit: 20 } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  const bids = query.data?.pages.flatMap((p) => p.items) ?? [];
  const columns: Column<Bid>[] = [
    {
      key: "bidder",
      header: "Участник",
      cell: (b) => (
        <span>
          @{b.bidder.username}
          {b.bidder.id === user?.id && <span className="text-text-muted"> (вы)</span>}
        </span>
      ),
    },
    { key: "amount", header: "Сумма", cell: (b) => <span className="tabular font-medium">{formatRub(b.amount)}</span> },
    {
      key: "time",
      header: "Время",
      cell: (b) => <time dateTime={b.created_at}>{formatRelativeDateTime(b.created_at)}</time>,
    },
  ];

  return (
    <section aria-labelledby="bids-heading" className="flex flex-col gap-4">
      <h2 id="bids-heading" className="text-xl font-semibold text-text">
        История ставок
      </h2>
      {query.isPending ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Загрузка истории ставок">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title="История ставок не загрузилась"
          description={query.error.message}
          action={<Button onClick={() => query.refetch()}>Повторить</Button>}
        />
      ) : bids.length === 0 ? (
        <EmptyState title={canBid ? "Ставок пока нет — сделайте первую" : "Ставок не было"} />
      ) : (
        <>
          <Table columns={columns} rows={bids} rowKey={(b) => b.id} caption="История ставок" />
          {query.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                Показать ещё
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
