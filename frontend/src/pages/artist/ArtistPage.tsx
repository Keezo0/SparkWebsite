// Публичный профиль Автора (экран 03_artist): FR-PROF-01 (профиль), FR-PROF-02/03 (портфолио, NSFW),
// ToS, лоты и отзывы (FR-REV-01). Вкладка — в адресе (?tab=lots|tos|reviews), чтобы ею можно было поделиться.
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";
import { artistProfileQuery, RatingLabel } from "@/entities/artist";
import { isApiError } from "@/shared/api/errors";
import type { ArtistProfile } from "@/shared/api/types";
import { AVAILABILITY_PUBLIC_LABEL } from "@/shared/config/labels";
import { routes, type ArtistTab } from "@/shared/config/routes";
import { plural } from "@/shared/lib/format";
import { Avatar, Button, ErrorState, PageTitle, Skeleton, StatusBadge, Tabs, TabsContent, TabsList } from "@/shared/ui";
import { ArtistLots, ArtistReviews, ArtistTos } from "./ArtistTabs";
import { PortfolioGrid } from "./PortfolioGrid";

const TABS: { value: ArtistTab; label: string }[] = [
  { value: "portfolio", label: "Портфолио" },
  { value: "lots", label: "Лоты" },
  { value: "tos", label: "ToS" },
  { value: "reviews", label: "Отзывы" },
];

export function ArtistPage() {
  const { username = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get("tab"))?.value ?? "portfolio";
  const query = useQuery(artistProfileQuery(username));

  if (query.isPending) return <ArtistSkeleton />;
  if (query.isError && query.data === undefined) {
    if (isApiError(query.error) && query.error.status === 404) {
      return (
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
          <PageTitle>Автор не найден</PageTitle>
          <p className="text-base text-text-muted">Проверьте адрес — возможно, Автор сменил username.</p>
          <Button asChild>
            <Link to={routes.catalog()}>В каталог</Link>
          </Button>
        </div>
      );
    }
    return <ErrorState title="Профиль не загрузился" description={query.error.message} action={<Button onClick={() => query.refetch()}>Повторить</Button>} />;
  }

  const artist = query.data;
  const setTab = (v: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "portfolio") next.delete("tab");
        else next.set("tab", v);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="flex flex-col gap-6">
      <ArtistHeader artist={artist} />
      <Tabs value={tab} onValueChange={setTab} activationMode="manual">
        <TabsList aria-label="Разделы профиля" items={TABS} />
        <TabsContent value="portfolio" className="flex flex-col gap-10 pt-6">
          <PortfolioGrid username={artist.username} />
          <section aria-labelledby="reviews-preview" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <h2 id="reviews-preview" className="text-xl font-semibold text-text">
                Отзывы
              </h2>
              {artist.reviews_count > 2 && (
                <Link to={routes.artist(artist.username, "reviews")} className="text-sm font-medium text-primary hover:underline">
                  Все отзывы
                </Link>
              )}
            </div>
            <ArtistReviews username={artist.username} limit={2} />
          </section>
        </TabsContent>
        <TabsContent value="lots" className="pt-6">
          <ArtistLots username={artist.username} />
        </TabsContent>
        <TabsContent value="tos" className="pt-6">
          <ArtistTos username={artist.username} />
        </TabsContent>
        <TabsContent value="reviews" className="pt-6">
          <ArtistReviews username={artist.username} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ArtistHeader({ artist }: { artist: ArtistProfile }) {
  return (
    <header className="flex flex-col gap-5">
      <div className="h-30 overflow-hidden rounded-card bg-placeholder sm:h-50">
        {artist.banner_url && <img src={artist.banner_url} alt="" className="size-full object-cover" />}
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <Avatar src={artist.avatar_url} name={artist.display_name || artist.username} size={96} className="border-4 border-surface" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <PageTitle className="text-display-md sm:text-[30px] sm:leading-9">{artist.display_name || artist.username}</PageTitle>
          <p className="flex flex-wrap gap-x-1.5 text-sm text-text-muted">
            <span>@{artist.username}</span>
            <span aria-hidden="true">·</span>
            <RatingLabel rating={artist.rating} count={artist.reviews_count} />
            <span aria-hidden="true">·</span>
            <span>{AVAILABILITY_PUBLIC_LABEL[artist.availability]}</span>
            <span aria-hidden="true">·</span>
            <span>
              {artist.completed_orders_count} {plural(artist.completed_orders_count, ["завершённый заказ", "завершённых заказа", "завершённых заказов"])}
            </span>
          </p>
          {artist.unpaid_count > 0 && (
            // FR-ORD-03: счётчик неоплаченных выигранных лотов виден в профиле.
            <StatusBadge className="self-start">
              Не оплатил выигранных лотов: {artist.unpaid_count}
            </StatusBadge>
          )}
          {artist.bio && <p className="max-w-prose whitespace-pre-line text-base text-text">{artist.bio}</p>}
        </div>
      </div>
    </header>
  );
}

function ArtistSkeleton() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-label="Загрузка профиля">
      <Skeleton className="h-30 rounded-card sm:h-50" />
      <div className="flex items-center gap-6">
        <Skeleton className="size-24 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    </div>
  );
}
