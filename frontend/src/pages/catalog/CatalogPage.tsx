// Каталог (экран 01_catalog): вкладки категорий, фильтры и сортировка в URL, поиск из шапки с задержкой
// 300 мс, «Показать ещё» по курсору (FR-CAT-01…05).
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useSearchParams } from "react-router";
import { LotGrid, LotGridSkeleton } from "@/entities/lot";
import { CatalogFilters } from "@/features/catalog-filters/CatalogFilters";
import {
  activeFilterCount,
  clearFilters,
  DEFAULT_SORT,
  LOT_SORTS,
  P,
  parseCatalogParams,
  toLotsQuery,
  withParam,
} from "@/features/catalog-filters/catalogParams";
import { api, unwrap } from "@/shared/api/client";
import { LOT_CATEGORIES, type LotSort } from "@/shared/api/types";
import { CATEGORY_TAB_LABEL, LOT_SORT_LABEL } from "@/shared/config/labels";
import { cn } from "@/shared/lib/cn";
import { plural } from "@/shared/lib/format";
import { syncServerTime } from "@/shared/lib/serverClock";
import { Button, EmptyState, ErrorState, FilterIcon, PageTitle, Select, Tabs, TabsList } from "@/shared/ui";

const ALL = "all";
const PAGE_SIZE = 24; // FR-CAT-04

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const state = parseCatalogParams(params);
  const apiQuery = toLotsQuery(state);
  const filtersCount = activeFilterCount(state);
  const filtersHeadingId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const query = useInfiniteQuery({
    queryKey: ["lots", "catalog", apiQuery],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const page = await unwrap(api.GET("/lots", { params: { query: { ...apiQuery, cursor: pageParam, limit: PAGE_SIZE } } }));
      syncServerTime(page.server_time);
      return page;
    },
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    // Пока грузится новый фильтр, старые карточки остаются на месте — без мигания скелетона.
    placeholderData: keepPreviousData,
  });

  const lots = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total;

  const set = (key: string, value: string | null) => setParams((prev) => withParam(prev, key, value));

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{state.q.trim() ? `Поиск: «${state.q.trim()}»` : "Каталог лотов"}</PageTitle>

      <Tabs value={state.category ?? ALL} onValueChange={(v) => set(P.category, v === ALL ? null : v)} activationMode="manual">
        <TabsList
          aria-label="Категории"
          items={[{ value: ALL, label: "Все" }, ...LOT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_TAB_LABEL[c] }))]}
        />
      </Tabs>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <aside className="lg:w-65 lg:shrink-0">
          <div className="flex items-center justify-between gap-3">
            <h2 id={filtersHeadingId} className="hidden text-xl font-semibold text-text lg:block">
              Фильтры
            </h2>
            {/* На мобильном панель фильтров сворачивается под кнопку. */}
            <Button
              variant="secondary"
              className="lg:hidden"
              leftIcon={<FilterIcon size={18} />}
              aria-expanded={filtersOpen}
              aria-controls="catalog-filters"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              Фильтры{filtersCount > 0 && ` · ${filtersCount}`}
            </Button>
          </div>
          <div id="catalog-filters" className={cn("mt-4", !filtersOpen && "hidden lg:block")}>
            <CatalogFilters headingId={filtersHeadingId} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <p className="text-base text-text-muted" aria-live="polite">
              {total !== undefined && `Найдено ${total} ${plural(total, ["лот", "лота", "лотов"])}`}
            </p>
            <Select
              label="Сортировка"
              containerClassName="w-full sm:w-70"
              value={state.sort}
              onChange={(e) => set(P.sort, e.target.value === DEFAULT_SORT ? null : e.target.value)}
              options={LOT_SORTS.map((s: LotSort) => ({ value: s, label: LOT_SORT_LABEL[s] }))}
            />
          </div>

          {query.isPending ? (
            <LotGridSkeleton />
          ) : query.isError && lots.length === 0 ? (
            <ErrorState
              title="Каталог не загрузился"
              description={query.error.message}
              action={<Button onClick={() => query.refetch()}>Повторить</Button>}
            />
          ) : lots.length === 0 ? (
            <EmptyState
              title="Лотов пока нет"
              description={
                state.q.trim() || filtersCount > 0
                  ? "По этим условиям ничего не нашлось — попробуйте другие слова или ослабьте фильтры."
                  : "Здесь появятся лоты, когда авторы их выставят."
              }
              action={
                filtersCount > 0 ? (
                  <Button variant="secondary" onClick={() => setParams((prev) => clearFilters(prev))}>
                    Сбросить фильтры
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div aria-busy={query.isPlaceholderData || undefined} className={cn("flex flex-col gap-6", query.isPlaceholderData && "opacity-60")}>
              <LotGrid lots={lots} />
              {query.hasNextPage && (
                <div className="flex justify-center">
                  <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                    Показать ещё
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
