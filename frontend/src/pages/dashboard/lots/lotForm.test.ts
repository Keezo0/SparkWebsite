import type { FileRef } from "@/shared/api/types";
import { draftSchema, emptyLotForm, formToLotInput, parseTags, submitSchema, toLocalInput, type LotFormValues } from "./lotForm";

const preview: FileRef = {
  id: "f1",
  url: "blob:1",
  content_type: "image/png",
  size: 10,
  visibility: "PUBLIC",
  original_name: "a.png",
};

const filled = (over: Partial<LotFormValues> = {}): LotFormValues => ({
  ...emptyLotForm(new Date(2026, 10, 26, 10, 30)),
  category: "YCH",
  title: "YCH: котик",
  description: "Входит один персонаж. Не рисую меха.",
  previews: [preview],
  starting_bid: "500",
  min_step: "100",
  buyout_price: "3 000",
  ...over,
});

const errors = (schema: typeof draftSchema, v: LotFormValues) => {
  const r = schema.safeParse(v);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

describe("форма лота (FR-LOT-01)", () => {
  it("новый лот стартует через час-два с округлением, торги двое суток", () => {
    const v = emptyLotForm(new Date(2026, 10, 26, 10, 30));
    expect(v.starts_at).toBe("2026-11-26T12:00");
    expect(v.ends_at).toBe("2026-11-28T12:00");
  });

  it("черновику нужны только категория и название", () => {
    expect(errors(draftSchema, { ...emptyLotForm(), category: "ADOPT", title: "Лис" })).toEqual({});
    expect(errors(draftSchema, emptyLotForm())).toMatchObject({ category: "Выберите категорию", title: "Введите название" });
  });

  it("для отправки нужны описание, превью и суммы", () => {
    const e = errors(submitSchema, { ...emptyLotForm(), category: "COMMISSION", title: "Портрет", min_step: "" });
    expect(e).toMatchObject({
      description: "Опишите, что входит в работу и чего вы не рисуете",
      previews: "Добавьте хотя бы одно превью",
      starting_bid: "Укажите стартовую ставку",
      min_step: "Укажите минимальный шаг",
    });
    expect(errors(submitSchema, filled())).toEqual({});
  });

  it("выкуп больше стартовой ставки (и в черновике тоже)", () => {
    expect(errors(draftSchema, filled({ buyout_price: "500" }))).toEqual({
      buyout_price: "Цена выкупа должна быть больше стартовой ставки",
    });
  });

  it("длительность торгов — от 1 часа до 14 суток", () => {
    const start = new Date(2026, 10, 26, 12, 0);
    const at = (minutes: number) => toLocalInput(new Date(start.getTime() + minutes * 60_000));
    const v = (end: string) => filled({ starts_at: toLocalInput(start), ends_at: end });
    expect(errors(submitSchema, v(at(30)))).toEqual({ ends_at: "Торги длятся от 1 часа до 14 суток" });
    expect(errors(submitSchema, v(at(60)))).toEqual({});
    expect(errors(submitSchema, v(at(14 * 24 * 60)))).toEqual({});
    expect(errors(submitSchema, v(at(14 * 24 * 60 + 1)))).toEqual({ ends_at: "Торги длятся от 1 часа до 14 суток" });
  });

  it("суммы уходят в копейках, пустой выкуп — null, теги без повторов", () => {
    const input = formToLotInput(filled({ tags: "Фэнтези, лес, , фэнтези", buyout_price: "" }));
    expect(input).toMatchObject({
      category: "YCH",
      starting_bid: 50000,
      min_step: 10000,
      buyout_price: null,
      tags: ["фэнтези", "лес"],
      preview_file_ids: ["f1"],
    });
    expect(input.starts_at).toBe(new Date(2026, 10, 26, 12, 0).toISOString());
  });

  it("parseTags приводит к нижнему регистру и убирает пустые", () => {
    expect(parseTags(" Лес ,,ЛЕС, ночь ")).toEqual(["лес", "ночь"]);
  });
});
