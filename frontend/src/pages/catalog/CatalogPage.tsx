// Каталог (экран 01). На Ф1 — вкладки категорий в URL, сетка карточек, «Показать ещё» и состояния
// загрузки/пустое/ошибка. Фильтры, сортировка и поиск с задержкой — этап Ф3 (FR-CAT-02/03).
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { LotCard, LotCardSkeleton } from "@/entities/lot";
import { api, unwrap } from "@/shared/api/client";
import { LOT_CATEGORIES, type LotCategory } from "@/shared/api/types";
import { CATEGORY_TAB_LABEL } from "@/shared/config/labels";
import { plural } from "@/shared/lib/format";
import { syncServerTime } from "@/shared/lib/serverClock";
import { Button, EmptyState, ErrorState, PageTitle, Tabs, TabsList } from "@/shared/ui";

const ALL = "all";

function parseCategory(v: string | null): LotCategory | undefined {
  return LOT_CATEGORIES.find((c) => c === v);
}

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const category = parseCategory(params.get("category"));
  const q = params.get("q") ?? undefined;

  const query = useInfiniteQuery({
    queryKey: ["lots", { category, q }],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const page = await unwrap(api.GET("/lots", { params: { query: { category, q, cursor: pageParam, limit: 24 } } }));
      syncServerTime(page.server_time);
      return page;
    },
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  const lots = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total;

  const setCategory = (value: string) => {
    const next = new URLSearchParams(params);
    if (value === ALL) next.delete("category");
    else next.set("category", value);
    setParams(next);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{q ? `Поиск: «${q}»` : "Каталог лотов"}</PageTitle>

      <Tabs value={category ?? ALL} onValueChange={setCategory} activationMode="manual">
        <TabsList
          aria-label="Категории"
          items={[{ value: ALL, label: "Все" }, ...LOT_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_TAB_LABEL[c] }))]}
        />
      </Tabs>

      {total !== undefined && (
        <p className="text-base text-text-muted" aria-live="polite">
          Найдено {total} {plural(total, ["лот", "лота", "лотов"])}
        </p>
      )}

      {query.isPending ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6" aria-busy="true" aria-label="Загрузка лотов">
          {Array.from({ length: 8 }, (_, i) => (
            <LotCardSkeleton key={i} />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Каталог не загрузился"
          description={query.error.message}
          action={<Button onClick={() => query.refetch()}>Повторить</Button>}
        />
      ) : lots.length === 0 ? (
        <EmptyState
          title="Лотов пока нет"
          description={q ? "По этому запросу ничего не нашлось — попробуйте другие слова." : "Здесь появятся лоты, когда авторы их выставят."}
        />
      ) : (
        <>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6">
            {lots.map((lot) => (
              <li key={lot.id}>
                <LotCard lot={lot} />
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
        </>
      )}
    </div>
  );
}
