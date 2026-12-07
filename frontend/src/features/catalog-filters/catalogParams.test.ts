import {
  activeFilterCount,
  clearFilters,
  normalizeTags,
  parseCatalogParams,
  priceError,
  toLotsQuery,
  withParam,
} from "./catalogParams";

const parse = (qs: string) => parseCatalogParams(new URLSearchParams(qs));

describe("параметры каталога в URL (FR-CAT-01/02)", () => {
  it("значения по умолчанию", () => {
    expect(parse("")).toEqual({
      category: undefined,
      q: "",
      sort: "ending_soon",
      priceFrom: "",
      priceTo: "",
      hasBuyout: false,
      tags: "",
      content: "all",
    });
    expect(toLotsQuery(parse(""))).toEqual({});
  });

  it("неизвестные значения отбрасываются", () => {
    const s = parse("category=PAINTING&sort=random&content=xxx");
    expect(s.category).toBeUndefined();
    expect(s.sort).toBe("ending_soon");
    expect(s.content).toBe("all");
  });

  it("рубли из адреса уходят в API копейками", () => {
    const q = toLotsQuery(parse("category=YCH&q=+котик+&sort=price_asc&price_from=1000&price_to=2500,5&has_buyout=true&tags=Фурри,+чиби,&content=sfw"));
    expect(Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined))).toEqual({
      category: "YCH",
      q: "котик",
      sort: "price_asc",
      price_min: 100000,
      price_max: 250050,
      has_buyout: true,
      tags: "фурри,чиби",
      content: "sfw",
    });
  });

  it("некорректная сумма не уходит в API и подсвечивается", () => {
    expect(toLotsQuery(parse("price_from=abc")).price_min).toBeUndefined();
    expect(priceError("abc")).not.toBeNull();
    expect(priceError("")).toBeNull();
    expect(priceError("1500")).toBeNull();
  });

  it("normalizeTags", () => expect(normalizeTags(" Фурри,, ЧИБИ ,")).toBe("фурри,чиби"));

  it("счётчик фильтров не учитывает категорию, поиск и сортировку", () => {
    expect(activeFilterCount(parse("category=YCH&q=кот&sort=newest"))).toBe(0);
    expect(activeFilterCount(parse("price_from=1&price_to=2&has_buyout=true&tags=a&content=nsfw"))).toBe(5);
  });

  it("withParam удаляет пустое значение", () => {
    const p = new URLSearchParams("q=кот&sort=newest");
    expect(withParam(p, "sort", null).toString()).toBe(new URLSearchParams("q=кот").toString());
    expect(withParam(p, "q", "").has("q")).toBe(false);
    expect(withParam(p, "tags", "чиби").get("tags")).toBe("чиби");
  });

  it("сброс фильтров сохраняет категорию, поиск и сортировку", () => {
    const p = clearFilters(new URLSearchParams("category=ADOPT&q=лис&sort=newest&price_from=1&tags=a&content=sfw&has_buyout=true"));
    expect(Object.fromEntries(p)).toEqual({ category: "ADOPT", q: "лис", sort: "newest" });
  });
});
