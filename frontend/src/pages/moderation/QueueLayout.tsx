// Раскладка очереди модерации: слева — карточки очереди, справа — карточка проверки выбранного элемента.
// На мобильном очередь идёт над карточкой.
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Button, Skeleton } from "@/shared/ui";

export function QueueLayout({
  label,
  queue,
  hasMore,
  loadingMore,
  onLoadMore,
  children,
}: {
  label: string;
  queue: ReactNode;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  children: ReactNode;
}) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2" aria-label={label}>
          {queue}
        </ul>
        {hasMore && (
          <Button variant="secondary" loading={loadingMore} onClick={onLoadMore}>
            Показать ещё
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}

export function QueueItem({
  selected,
  onSelect,
  image,
  title,
  meta,
}: {
  selected: boolean;
  onSelect: () => void;
  /** undefined — без миниатюры (споры). */
  image?: string | null;
  title: ReactNode;
  meta: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-3 rounded-card border p-3 text-left",
          selected ? "border-accent bg-surface" : "border-border bg-surface hover:bg-surface-muted",
        )}
      >
        {image !== undefined &&
          (image ? (
            <img src={image} alt="" className="size-12 shrink-0 rounded-input object-cover" />
          ) : (
            <span className="size-12 shrink-0 rounded-input bg-surface-muted" aria-hidden />
          ))}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-base font-semibold text-text">{title}</span>
          <span className="text-caption text-text-muted">{meta}</span>
        </span>
      </button>
    </li>
  );
}

export function QueueSkeleton({ label }: { label: string }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]" role="status" aria-label={label}>
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-18 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-96 rounded-panel" />
    </div>
  );
}
