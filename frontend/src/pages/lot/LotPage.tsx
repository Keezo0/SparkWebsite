// Страница лота (экран 02_lot): FR-LOT-04 — галерея, описание, автор, теги, категория и «что будет после
// победы», панель ставок, история ставок. Real-time — комната lot:{id} (FR-AUC-06).
// На мобильном панель ставок идёт под галереей, а внизу экрана закреплена короткая панель (DESIGN.md, адаптив).
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { Link, useParams } from "react-router";
import { artistProfileQuery, RatingLabel } from "@/entities/artist";
import { afterWinSteps, lotDetailQuery } from "@/entities/lot";
import { useSession } from "@/entities/session";
import { BidPanel } from "@/features/bid/BidPanel";
import { useLotRealtime } from "@/features/lot-realtime/useLotRealtime";
import { isApiError } from "@/shared/api/errors";
import type { LotDetail } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import { formatCountdown, formatRub } from "@/shared/lib/format";
import { ENDING_SOON_MS, useCountdown } from "@/shared/lib/serverClock";
import { Button, CategoryBadge, ErrorState, PageTitle, Panel, Skeleton, StatusBadge } from "@/shared/ui";
import { BidHistory } from "./BidHistory";
import { LotGallery } from "./LotGallery";

export function LotPage() {
  const { id = "" } = useParams();
  const { user } = useSession();
  const query = useQuery(lotDetailQuery(id, user?.id ?? null));
  const bidInput = useRef<HTMLInputElement>(null);
  useLotRealtime(id);

  if (query.isPending) return <LotPageSkeleton />;
  if (query.isError && query.data === undefined) {
    if (isApiError(query.error) && query.error.status === 404) {
      return (
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
          <PageTitle>Лот не найден</PageTitle>
          <p className="text-base text-text-muted">Возможно, ссылка устарела или лот ещё на модерации.</p>
          <Button asChild>
            <Link to={routes.catalog()}>В каталог</Link>
          </Button>
        </div>
      );
    }
    return (
      <ErrorState
        title="Лот не загрузился"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }

  const lot = query.data;
  const showMobileBar = lot.status === "ACTIVE" && !lot.is_mine;

  return (
    // key: при переходе на другой лот (ссылка из уведомления, тег) страница не размонтируется —
    // без ключа введённая ставка, ошибка и выбранное превью переехали бы на чужой лот.
    <div key={lot.id} className={cn("flex flex-col gap-10", showMobileBar && "pb-20 lg:pb-0")}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,484px)]">
        <div className="min-w-0">
          <LotGallery title={lot.title} previews={lot.previews} nsfw={lot.is_nsfw} />
        </div>

        <aside aria-label="Торги" className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <Panel className="flex flex-col gap-5">
            <LotHeader lot={lot} />
            <div id="bid-panel">
              <BidPanel lot={lot} inputRef={bidInput} />
            </div>
          </Panel>
        </aside>

        <LotDetails lot={lot} />
      </div>

      <BidHistory lotId={lot.id} canBid={lot.status === "ACTIVE"} />

      {showMobileBar && <MobileBidBar lot={lot} onBid={() => focusBid(bidInput.current)} />}
    </div>
  );
}

function focusBid(input: HTMLInputElement | null) {
  document.getElementById("bid-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
  input?.focus({ preventScroll: true });
}

function LotHeader({ lot }: { lot: LotDetail }) {
  const artist = useQuery(artistProfileQuery(lot.artist.username));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <CategoryBadge category={lot.category} />
        {lot.is_nsfw && <StatusBadge>NSFW</StatusBadge>}
      </div>
      <h1 className="text-display-sm font-bold text-text sm:text-display-md">{lot.title}</h1>
      <p className="flex flex-wrap gap-x-1.5 text-sm text-text-muted">
        <Link to={routes.artist(lot.artist.username)} className="font-medium text-primary hover:underline">
          @{lot.artist.username}
        </Link>
        {artist.data && (
          <>
            <span aria-hidden="true">·</span>
            <RatingLabel rating={artist.data.rating} count={artist.data.reviews_count} />
          </>
        )}
        {lot.tos && (
          <>
            <span aria-hidden="true">·</span>
            <Link to={routes.artist(lot.artist.username, "tos")} className="hover:underline">
              ToS v{lot.tos.version}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

function LotDetails({ lot }: { lot: LotDetail }) {
  const steps = afterWinSteps(lot.category, lot.tos);
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <section aria-labelledby="description-heading" className="flex flex-col gap-2">
        <h2 id="description-heading" className="text-xl font-semibold text-text">
          Описание
        </h2>
        <p className="max-w-prose whitespace-pre-line text-base text-text">{lot.description || "Автор не добавил описание."}</p>
      </section>

      <section aria-labelledby="after-win-heading" className="flex flex-col gap-2">
        <h2 id="after-win-heading" className="text-xl font-semibold text-text">
          Что будет после победы
        </h2>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-base text-text">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>

      {lot.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Теги">
          {lot.tags.map((t) => (
            <li key={t}>
              <Link to={`${routes.catalog()}?tags=${encodeURIComponent(t)}`} className="rounded-badge">
                <StatusBadge className="hover:bg-border">{t}</StatusBadge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Короткая панель внизу экрана на мобильном: таймер, цена и переход к форме ставки. */
function MobileBidBar({ lot, onBid }: { lot: LotDetail; onBid: () => void }) {
  const left = useCountdown(lot.ends_at);
  const endingSoon = left !== null && left < ENDING_SOON_MS;
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-border bg-surface px-(--page-padding) py-3 lg:hidden">
      <div className="flex min-w-0 flex-col">
        <span className="tabular text-lg font-bold text-text">{formatRub(lot.current_bid ?? lot.starting_bid)}</span>
        <span className={cn("tabular text-caption", endingSoon ? "text-danger" : "text-primary")}>
          Осталось {left === null ? "—" : formatCountdown(left)}
        </span>
      </div>
      <Button onClick={onBid}>Сделать ставку</Button>
    </div>
  );
}

function LotPageSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,484px)]" role="status" aria-label="Загрузка лота">
      <Skeleton className="aspect-[43/26] rounded-card" />
      <div className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-6">
        <Skeleton className="h-5.5 w-16 rounded-badge" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-24 rounded-card" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    </div>
  );
}
