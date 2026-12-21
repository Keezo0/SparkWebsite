import { cn } from "@/shared/lib/cn";
import { Button } from "./Button";

/** Нужная часть результата useInfiniteQuery. */
export interface LoadMoreQuery {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
}

/**
 * «Показать ещё» для списков по курсору (каталог, история ставок, заказы, уведомления, очереди).
 * Если следующая страница не загрузилась, говорит об этом и предлагает повторить — а не молча
 * оставляет кнопку, по которой «ничего не происходит». Уже показанный список при этом остаётся.
 */
export function LoadMore({ query, className }: { query: LoadMoreQuery; className?: string }) {
  if (!query.hasNextPage) return null;
  const failed = query.isFetchNextPageError && !query.isFetchingNextPage;
  return (
    <div className={cn("flex flex-col items-center gap-2", className)}>
      {failed && (
        <p role="alert" className="text-center text-base text-danger">
          Следующая страница не загрузилась. Проверьте соединение и попробуйте ещё раз.
        </p>
      )}
      <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
        {failed ? "Повторить" : "Показать ещё"}
      </Button>
    </div>
  );
}
