import { Link } from "react-router";
import type { LotCard as LotCardData } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import { formatRub } from "@/shared/lib/format";
import { CategoryBadge, StatusBadge } from "@/shared/ui";
import { LotTimer } from "./LotTimer";

/**
 * Карточка лота (FR-CAT-05, DESIGN.md «Карточка лота»): превью 187, бейдж категории, название 16/600,
 * @автор, текущая ставка 15/700, «выкуп N ₽» справа, таймер. Вся карточка — ссылка на лот.
 */
export function LotCard({ lot, className }: { lot: LotCardData; className?: string }) {
  const price = lot.current_bid ?? lot.starting_bid;
  return (
    <article
      className={cn(
        "group relative flex flex-col rounded-card border border-border bg-surface p-2 transition-colors hover:border-border-strong",
        className,
      )}
    >
      <div className="relative h-46.75 overflow-hidden rounded-button bg-placeholder">
        {lot.preview_url && (
          <img
            src={lot.preview_url}
            alt=""
            loading="lazy"
            className={cn("size-full object-cover", lot.is_nsfw && "scale-110 blur-xl")}
          />
        )}
        {lot.is_nsfw && <StatusBadge className="absolute left-2 top-2">NSFW</StatusBadge>}
      </div>
      <div className="flex flex-col gap-1 px-2 pb-2 pt-3">
        <CategoryBadge category={lot.category} className="self-start" />
        <h3 className="mt-2 truncate text-lg font-semibold text-text">
          {/* Растянутая ссылка: кликабельна вся карточка, а в порядке фокуса — одна ссылка. */}
          <Link to={routes.lot(lot.id)} className="after:absolute after:inset-0 after:rounded-card">
            {lot.title}
          </Link>
        </h3>
        <p className="text-caption text-text-muted">@{lot.artist.username}</p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="tabular text-[15px] font-bold text-text">
            <span className="sr-only">{lot.current_bid === null ? "Стартовая ставка: " : "Текущая ставка: "}</span>
            {formatRub(price)}
          </span>
          {lot.buyout_price !== null && (
            <span className="tabular text-caption text-text-muted">выкуп {formatRub(lot.buyout_price)}</span>
          )}
        </div>
        <LotTimer lot={lot} className="mt-1 text-caption font-medium" />
      </div>
    </article>
  );
}

/** Скелетон карточки для состояния загрузки каталога. */
export function LotCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col rounded-card border border-border bg-surface p-2">
      <div className="h-46.75 animate-pulse rounded-button bg-surface-muted" />
      <div className="flex flex-col gap-2 px-2 pb-2 pt-3">
        <div className="h-5.5 w-16 animate-pulse rounded-badge bg-surface-muted" />
        <div className="h-5 w-3/4 animate-pulse rounded-input bg-surface-muted" />
        <div className="h-4 w-1/3 animate-pulse rounded-input bg-surface-muted" />
        <div className="h-5 w-1/2 animate-pulse rounded-input bg-surface-muted" />
      </div>
    </div>
  );
}
