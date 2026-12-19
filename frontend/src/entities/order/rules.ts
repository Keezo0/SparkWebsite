// Правила заказа для интерфейса (SPEC 5.2, 5.3; FR-ORD-04…11). Сервер проверяет их сам —
// здесь они решают, какие кнопки показать и почему кнопка недоступна.
import type { OrderDetail, OrderSummary, Stage, StageRef } from "@/shared/api/types";
import { ORDER_CANCEL_REASON_LABEL, ORDER_STATUS_LABEL, STAGE_STATUS_SHORT_LABEL } from "@/shared/config/labels";

/** Активный этап — первый из не утверждённых (FR-ORD-04). null — все утверждены. */
export function activeStage(stages: readonly Stage[]): Stage | null {
  return [...stages].sort((a, b) => a.stage_order - b.stage_order).find((s) => s.status !== "APPROVED") ?? null;
}

/** Сколько правок осталось на этапе по ToS заказа (FR-ORD-06). */
export function revisionsLeft(stage: Pick<Stage, "revisions_limit" | "revisions_used">): number {
  return Math.max(0, stage.revisions_limit - stage.revisions_used);
}

/** «Передача» адопта: правок нет, только подтверждение получения (FR-ORD-06). */
export function isHandover(order: Pick<OrderSummary, "lot">): boolean {
  return order.lot.category === "ADOPT";
}

/** Что Клиент может сделать с этапом, пока заказ в работе. */
export function buyerStageActions(order: Pick<OrderDetail, "status" | "lot">, stage: Stage) {
  const reviewable = order.status === "IN_PROGRESS" && stage.status === "SUBMITTED";
  const left = revisionsLeft(stage);
  return {
    canApprove: reviewable,
    /** Кнопка «Запросить правки» видна (у адопта её нет совсем). */
    showRevisions: reviewable && !isHandover(order),
    canRequestRevisions: reviewable && !isHandover(order) && left > 0,
    revisionsLeft: left,
  };
}

/** Автор загружает файл, когда этап ждёт работы или по нему запрошены правки (FR-ORD-05, SPEC 5.3). */
export function artistCanUpload(order: Pick<OrderDetail, "status">, stage: Stage): boolean {
  return order.status === "IN_PROGRESS" && (stage.status === "PENDING" || stage.status === "REVISION_REQUESTED");
}

export type DisputeAvailability = { kind: "available" } | { kind: "later"; at: string } | { kind: "unavailable" };

/**
 * Можно ли Клиенту открыть спор (FR-ORD-11): только по заказу IN_PROGRESS и только после
 * dispute_available_at — срок выполнения истёк или Автор 7 суток не отвечает на правки. Момент считает сервер.
 */
export function disputeAvailability(
  order: Pick<OrderDetail, "status" | "dispute_available_at">,
  nowMs: number,
): DisputeAvailability {
  if (order.status !== "IN_PROGRESS" || !order.dispute_available_at) return { kind: "unavailable" };
  return Date.parse(order.dispute_available_at) <= nowMs
    ? { kind: "available" }
    : { kind: "later", at: order.dispute_available_at };
}

/** «В работе», «Отменён (не оплачен)». */
export function orderStatusLabel(order: Pick<OrderSummary, "status" | "cancel_reason_type">): string {
  const base = ORDER_STATUS_LABEL[order.status];
  return order.status === "CANCELLED" && order.cancel_reason_type
    ? `${base} (${ORDER_CANCEL_REASON_LABEL[order.cancel_reason_type]})`
    : base;
}

/** «Финал — на проверке»; без активного этапа — «—». */
export function stageShortLabel(stage: StageRef | null): string {
  return stage ? `${stage.title} — ${STAGE_STATUS_SHORT_LABEL[stage.status]}` : "—";
}

/** Где сейчас деньги — строка «Сумма» на странице заказа: «1 260 ₽ · удержано ЮKassa» (экран 08, FR-PAY-*). */
export function moneyStateLabel(order: Pick<OrderSummary, "status" | "cancel_reason_type">): string {
  switch (order.status) {
    case "AWAITING_PAYMENT":
      return "ждёт оплаты";
    case "IN_PROGRESS":
    case "DISPUTE":
      return "удержано ЮKassa";
    case "COMPLETED":
      return "выплачено Автору";
    case "CANCELLED":
      return order.cancel_reason_type === "UNPAID" ? "не оплачено" : "возвращено Клиенту";
  }
}

export type OrderListAction = "pay" | "review" | "open" | "none";

/**
 * Кнопка в строке «Мои заказы» (экран 07): Клиенту — «Оплатить» до оплаты и «Оставить отзыв» после
 * завершения (FR-REV-01); у заказа, отменённого из-за неоплаты, открывать нечего.
 */
export function orderListAction(
  order: Pick<OrderSummary, "status" | "cancel_reason_type" | "has_review">,
  role: "buyer" | "artist",
): OrderListAction {
  if (order.status === "CANCELLED" && order.cancel_reason_type === "UNPAID") return "none";
  if (role === "buyer" && order.status === "AWAITING_PAYMENT") return "pay";
  if (role === "buyer" && order.status === "COMPLETED" && !order.has_review) return "review";
  return "open";
}

/** Бриф нужен YCH и Коммишену (FR-ORD-02); для адопта сразу оплата. */
export function needsBrief(order: Pick<OrderSummary, "lot">): boolean {
  return order.lot.category !== "ADOPT";
}

/**
 * Основание спора для очереди Модератора (экран 16, FR-ORD-11): Автор молчит после запроса правок
 * или истёк срок выполнения.
 */
export function disputeGroundLabel(order: Pick<OrderSummary, "current_stage">): string {
  return order.current_stage?.status === "REVISION_REQUESTED" ? "нет ответа на правки 7 дн" : "срок выполнения прошёл";
}
