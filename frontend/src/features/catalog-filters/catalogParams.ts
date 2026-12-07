// Состояние каталога живёт в URL (FR-CAT-01/02): ссылкой можно поделиться, «назад» возвращает фильтры.
// Суммы в адресе — в рублях, как их вводит человек; в API уходят копейки (openapi.yaml, Money).
import { LOT_CATEGORIES, type ContentFilter, type LotCategory, type LotSort } from "@/shared/api/types";
import { rublesToKopecks } from "@/shared/lib/format";

export const LOT_SORTS = ["ending_soon", "newest", "price_asc", "price_desc"] as const satisfies readonly LotSort[];
export const CONTENT_FILTERS = ["all", "sfw", "nsfw"] as const satisfies readonly ContentFilter[];
export const DEFAULT_SORT: LotSort = "ending_soon";

/** Ключи в адресе каталога. */
export const P = {
  category: "category",
  q: "q",
  sort: "sort",
  priceFrom: "price_from",
  priceTo: "price_to",
  hasBuyout: "has_buyout",
  tags: "tags",
  content: "content",
} as const;

export interface CatalogState {
  category?: LotCategory;
  q: string;
  sort: LotSort;
  /** Как введено, в рублях. */
  priceFrom: string;
  priceTo: string;
  hasBuyout: boolean;
  /** Через запятую, как введено. */
  tags: string;
  content: ContentFilter;
}

const pick = <T extends string>(list: readonly T[], v: string | null): T | undefined => list.find((x) => x === v);

export function parseCatalogParams(p: URLSearchParams): CatalogState {
  return {
    category: pick(LOT_CATEGORIES, p.get(P.category)),
    q: p.get(P.q) ?? "",
    sort: pick(LOT_SORTS, p.get(P.sort)) ?? DEFAULT_SORT,
    priceFrom: p.get(P.priceFrom) ?? "",
    priceTo: p.get(P.priceTo) ?? "",
    hasBuyout: p.get(P.hasBuyout) === "true",
    tags: p.get(P.tags) ?? "",
    content: pick(CONTENT_FILTERS, p.get(P.content)) ?? "all",
  };
}

/** «Фурри,  чиби ,» → «фурри,чиби». */
export function normalizeTags(input: string): string {
  return input
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .join(",");
}

/** Параметры GET /lots. Значения по умолчанию не передаются, некорректные суммы — тоже. */
export function toLotsQuery(s: CatalogState) {
  const tags = normalizeTags(s.tags);
  return {
    category: s.category,
    q: s.q.trim() || undefined,
    sort: s.sort === DEFAULT_SORT ? undefined : s.sort,
    price_min: rublesToKopecks(s.priceFrom) ?? undefined,
    price_max: rublesToKopecks(s.priceTo) ?? undefined,
    has_buyout: s.hasBuyout || undefined,
    tags: tags || undefined,
    content: s.content === "all" ? undefined : s.content,
  };
}

/** Ошибка суммы для подсказки под полем; пусто — не ошибка. */
export function priceError(input: string): string | null {
  return input.trim() && rublesToKopecks(input) === null ? "Введите сумму числом, например 1500" : null;
}

/** Сколько фильтров панели включено (категория, поиск и сортировка не считаются). */
export function activeFilterCount(s: CatalogState): number {
  return [s.priceFrom.trim(), s.priceTo.trim(), s.hasBuyout, normalizeTags(s.tags), s.content !== "all"].filter(Boolean).length;
}

/** Новый адрес: меняем одно значение, пустое удаляем. */
export function withParam(params: URLSearchParams, key: string, value: string | null): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value === null || value === "") next.delete(key);
  else next.set(key, value);
  return next;
}

/** Сбросить фильтры панели, сохранив категорию, поиск и сортировку. */
export function clearFilters(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  [P.priceFrom, P.priceTo, P.hasBuyout, P.tags, P.content].forEach((k) => next.delete(k));
  return next;
}
