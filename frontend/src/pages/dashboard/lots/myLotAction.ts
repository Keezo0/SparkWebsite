// Действие в строке «Мои лоты» (экран 09) по статусу лота — FR-LOT-03, FR-AUTH-03/04.
import type { MyLot } from "@/shared/api/types";

export type MyLotAction =
  | { kind: "submit" } // черновик → «Отправить на модерацию»
  | { kind: "fix" } // отклонён → «Исправить»
  | { kind: "waiting" } // на проверке → «ждёт модератора»
  | { kind: "cancel" } // запланирован или идёт без ставок → «Отменить»
  | { kind: "order"; orderId: string } // завершён с победителем → «К заказу»
  | { kind: "none" };

export function myLotAction(lot: Pick<MyLot, "status" | "bids_count" | "order_id">): MyLotAction {
  switch (lot.status) {
    case "DRAFT":
      return { kind: "submit" };
    case "REJECTED":
      return { kind: "fix" };
    case "PENDING_REVIEW":
      return { kind: "waiting" };
    case "SCHEDULED":
    case "ACTIVE":
      // После первой ставки лот отменить нельзя (FR-LOT-03, SPEC 5.1).
      return lot.bids_count === 0 ? { kind: "cancel" } : { kind: "none" };
    case "FINISHED":
    case "BOUGHT_OUT":
      return lot.order_id ? { kind: "order", orderId: lot.order_id } : { kind: "none" };
    case "CANCELLED":
      return { kind: "none" };
  }
}

/** Торги ещё не начинались — ставок и окончания нет («—»). */
export const isBeforeAuction = (lot: Pick<MyLot, "status">) =>
  lot.status === "DRAFT" || lot.status === "PENDING_REVIEW" || lot.status === "REJECTED";
