// Панель фильтров каталога (экран 01, FR-CAT-02): ставка от и до, наличие выкупа, теги, контент.
// Всё состояние — в адресе; текстовые поля применяются через 300 мс после ввода.
import { useSearchParams } from "react-router";
import type { ContentFilter } from "@/shared/api/types";
import { CONTENT_FILTER_LABEL } from "@/shared/config/labels";
import { Button, Checkbox, Field, SegmentedControl } from "@/shared/ui";
import { CONTENT_FILTERS, clearFilters, P, parseCatalogParams, priceError, withParam } from "./catalogParams";
import { useUrlTextParam } from "./useUrlTextParam";

export function CatalogFilters({ headingId }: { headingId: string }) {
  const [params, setParams] = useSearchParams();
  const state = parseCatalogParams(params);
  const priceFrom = useUrlTextParam(P.priceFrom);
  const priceTo = useUrlTextParam(P.priceTo);
  const tags = useUrlTextParam(P.tags);

  const set = (key: string, value: string | null) => setParams((prev) => withParam(prev, key, value));

  return (
    <form
      role="search"
      aria-labelledby={headingId}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        priceFrom.flush();
        priceTo.flush();
        tags.flush();
      }}
    >
      <Field
        label="Ставка от"
        inputMode="decimal"
        placeholder="0 ₽"
        value={priceFrom.value}
        onChange={(e) => priceFrom.onChange(e.target.value)}
        error={priceError(priceFrom.value)}
        className="tabular"
      />
      <Field
        label="Ставка до"
        inputMode="decimal"
        placeholder="10 000 ₽"
        value={priceTo.value}
        onChange={(e) => priceTo.onChange(e.target.value)}
        error={priceError(priceTo.value)}
        className="tabular"
      />
      <Checkbox
        label="Есть цена выкупа"
        checked={state.hasBuyout}
        onCheckedChange={(v) => set(P.hasBuyout, v === true ? "true" : null)}
      />
      <Field
        label="Теги"
        placeholder="например: фурри, чиби"
        hint="Через запятую — покажем лоты со всеми тегами"
        value={tags.value}
        onChange={(e) => tags.onChange(e.target.value)}
      />
      <SegmentedControl<ContentFilter>
        label="Контент"
        value={state.content}
        onValueChange={(v) => set(P.content, v === "all" ? null : v)}
        options={CONTENT_FILTERS.map((c) => ({ value: c, label: CONTENT_FILTER_LABEL[c] }))}
      />
      {/* Enter в поле применяет фильтр сразу, не дожидаясь задержки. */}
      <button type="submit" className="sr-only" tabIndex={-1}>
        Применить
      </button>
      <Button variant="secondary" fullWidth onClick={() => setParams((prev) => clearFilters(prev))}>
        Сбросить фильтры
      </Button>
    </form>
  );
}
