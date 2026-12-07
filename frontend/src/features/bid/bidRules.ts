// Проверки ставки до отправки (FR-AUC-01, FR-AUC-03, FR-AUTH-06, FR-PROF-05). Сервер проверяет всё то же
// самое в транзакции с блокировкой лота; клиент лишь не даёт отправить заведомо отклонённую ставку
// и объясняет, почему кнопка недоступна.
import type { LotDetail, Me, StalePriceDetails } from "@/shared/api/types";
import { formatRub, rublesToKopecks } from "@/shared/lib/format";

export type BidAvailability =
  | { kind: "guest" }
  | { kind: "own" }
  | { kind: "not-active" }
  | { kind: "no-tos" } // Автор не заполнил ToS — ставить нельзя (FR-PROF-05)
  | { kind: "leader" }
  | { kind: "needs-tos" }
  | { kind: "ok" };

/** Можно ли ставить и почему нет. Порядок проверок — как на сервере. */
export function bidAvailability(lot: LotDetail, me: Me | null): BidAvailability {
  if (!me) return { kind: "guest" };
  if (lot.is_mine) return { kind: "own" };
  if (lot.status !== "ACTIVE") return { kind: "not-active" };
  if (!lot.tos) return { kind: "no-tos" };
  if (lot.leader?.id === me.id) return { kind: "leader" };
  if (!lot.my_tos_accepted) return { kind: "needs-tos" };
  return { kind: "ok" };
}

/** Подпись под недоступной кнопкой «Сделать ставку» (DESIGN.md: неактивная кнопка объясняет почему). */
export function bidDisabledReason(a: BidAvailability): string | null {
  switch (a.kind) {
    case "leader":
      return "Вы лидер торгов — ставить снова не нужно, пока вашу ставку не перебили.";
    case "needs-tos":
      return "Примите ToS автора, чтобы сделать ставку.";
    case "no-tos":
      return "Автор ещё не заполнил условия — ставки недоступны.";
    default:
      return null;
  }
}

export type ParsedBid = { ok: true; amount: number; isBuyout: boolean } | { ok: false; error: string };

/** Сумма из поля (в рублях) → копейки с проверкой минимума. Ставка ≥ цены выкупа = выкуп (FR-AUC-03). */
export function parseBid(input: string, lot: Pick<LotDetail, "min_next_bid" | "buyout_price">): ParsedBid {
  if (input.trim() === "") return { ok: false, error: `Введите сумму — от ${formatRub(lot.min_next_bid)}` };
  const amount = rublesToKopecks(input);
  if (amount === null) return { ok: false, error: "Введите сумму в рублях, например 1300" };
  if (amount < lot.min_next_bid) return { ok: false, error: `Минимальная ставка — ${formatRub(lot.min_next_bid)}` };
  const isBuyout = lot.buyout_price !== null && amount >= lot.buyout_price;
  return { ok: true, amount: isBuyout ? lot.buyout_price! : amount, isBuyout };
}

/** Детали 409 STALE_PRICE из error.details (openapi.yaml#/components/schemas/StalePriceDetails). */
export function readStalePrice(details: Record<string, unknown>): StalePriceDetails | null {
  const { current_bid, min_next_bid, ends_at } = details;
  if (typeof current_bid === "number" && typeof min_next_bid === "number" && typeof ends_at === "string") {
    return { current_bid, min_next_bid, ends_at };
  }
  return null;
}

export function stalePriceMessage(d: StalePriceDetails): string {
  return `Ставку перебили: сейчас ${formatRub(d.current_bid)}. Минимальная ставка — ${formatRub(d.min_next_bid)}.`;
}
