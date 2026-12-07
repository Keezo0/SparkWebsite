import type { LotDetail, Me } from "@/shared/api/types";
import { bidAvailability, bidDisabledReason, parseBid, readStalePrice, stalePriceMessage } from "./bidRules";

const sp = (s: string) => s.replace(/\s/g, " ");

const me = { id: "me" } as Me;
const tos = { id: "tos-3", version: 3 } as LotDetail["tos"];

function lot(patch: Partial<LotDetail> = {}): LotDetail {
  return {
    status: "ACTIVE",
    is_mine: false,
    tos,
    leader: { id: "other" },
    my_tos_accepted: true,
    min_next_bid: 130000,
    buyout_price: 300000,
    ...patch,
  } as LotDetail;
}

describe("bidAvailability — кто и когда может ставить", () => {
  it("гостю — вход", () => expect(bidAvailability(lot(), null).kind).toBe("guest"));
  it("свой лот (FR-AUTH-06)", () => expect(bidAvailability(lot({ is_mine: true }), me).kind).toBe("own"));
  it("торги не идут", () => {
    for (const status of ["SCHEDULED", "FINISHED", "BOUGHT_OUT", "CANCELLED"] as const) {
      expect(bidAvailability(lot({ status }), me).kind).toBe("not-active");
    }
  });
  it("у Автора нет ToS — ставить нельзя (FR-PROF-05)", () => expect(bidAvailability(lot({ tos: null }), me).kind).toBe("no-tos"));
  it("лидер не перебивает сам себя (FR-AUC-01)", () =>
    expect(bidAvailability(lot({ leader: { id: "me" } as LotDetail["leader"] }), me).kind).toBe("leader"));
  it("без принятой ToS — сначала принять", () => expect(bidAvailability(lot({ my_tos_accepted: false }), me).kind).toBe("needs-tos"));
  it("всё в порядке", () => expect(bidAvailability(lot(), me).kind).toBe("ok"));
  it("свой лот проверяется раньше статуса", () =>
    expect(bidAvailability(lot({ is_mine: true, status: "FINISHED" }), me).kind).toBe("own"));
});

describe("bidDisabledReason", () => {
  it("объясняет недоступную кнопку", () => {
    expect(bidDisabledReason({ kind: "leader" })).toMatch(/лидер/);
    expect(bidDisabledReason({ kind: "needs-tos" })).toMatch(/ToS/);
    expect(bidDisabledReason({ kind: "no-tos" })).toMatch(/не заполнил/);
    expect(bidDisabledReason({ kind: "ok" })).toBeNull();
  });
});

describe("parseBid — сумма в рублях → копейки (FR-AUC-01, FR-AUC-03)", () => {
  it("пустое поле", () => {
    const r = parseBid("  ", lot());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(sp(r.error)).toBe("Введите сумму — от 1 300 ₽");
  });
  it("не число", () => expect(parseBid("тысяча", lot()).ok).toBe(false));
  it("меньше минимума", () => {
    const r = parseBid("1299", lot());
    expect(r).toEqual({ ok: false, error: expect.stringContaining("Минимальная ставка") });
  });
  it("ровно минимум", () => expect(parseBid("1300", lot())).toEqual({ ok: true, amount: 130000, isBuyout: false }));
  it("пробелы и знак рубля", () => expect(parseBid("1 500 ₽", lot())).toEqual({ ok: true, amount: 150000, isBuyout: false }));
  it("ставка ≥ цены выкупа — выкуп по цене выкупа", () =>
    expect(parseBid("5000", lot())).toEqual({ ok: true, amount: 300000, isBuyout: true }));
  it("без цены выкупа большая ставка — обычная", () =>
    expect(parseBid("5000", lot({ buyout_price: null }))).toEqual({ ok: true, amount: 500000, isBuyout: false }));
});

describe("409 STALE_PRICE", () => {
  it("читает детали ошибки", () => {
    const d = { current_bid: 140000, min_next_bid: 150000, ends_at: "2026-12-07T12:00:00Z" };
    expect(readStalePrice(d)).toEqual(d);
    expect(sp(stalePriceMessage(d))).toBe("Ставку перебили: сейчас 1 400 ₽. Минимальная ставка — 1 500 ₽.");
  });
  it("неполные детали — null", () => expect(readStalePrice({ current_bid: 1 })).toBeNull());
});
