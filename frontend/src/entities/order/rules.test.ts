import type { OrderDetail, Stage } from "@/shared/api/types";
import {
  activeStage,
  artistCanUpload,
  buyerStageActions,
  disputeAvailability,
  disputeGroundLabel,
  moneyStateLabel,
  needsBrief,
  orderListAction,
  orderStatusLabel,
  revisionsLeft,
  stageShortLabel,
} from "./rules";

const stage = (over: Partial<Stage>): Stage => ({
  id: "s",
  stage_order: 1,
  title: "Скетч",
  status: "PENDING",
  revisions_used: 0,
  revisions_limit: 2,
  is_final: false,
  file: null,
  note: null,
  version: 0,
  submitted_at: null,
  auto_approve_at: null,
  revisions: [],
  ...over,
});

const ych = { lot: { id: "l", title: "YCH", category: "YCH" as const, preview_url: null } };
const adopt = { lot: { id: "l", title: "Адопт", category: "ADOPT" as const, preview_url: null } };

describe("activeStage (FR-ORD-04)", () => {
  it("первый не утверждённый по порядку", () => {
    const stages = [
      stage({ id: "final", stage_order: 2, title: "Финал" }),
      stage({ id: "sketch", stage_order: 1, status: "APPROVED" }),
    ];
    expect(activeStage(stages)?.id).toBe("final");
  });
  it("все утверждены — активного нет", () => {
    expect(activeStage([stage({ status: "APPROVED" })])).toBeNull();
  });
});

describe("правки (FR-ORD-06)", () => {
  it("остаток не уходит в минус", () => {
    expect(revisionsLeft({ revisions_limit: 2, revisions_used: 1 })).toBe(1);
    expect(revisionsLeft({ revisions_limit: 2, revisions_used: 3 })).toBe(0);
  });

  it("на загруженном этапе можно утвердить и запросить правки, пока есть лимит", () => {
    const order = { ...ych, status: "IN_PROGRESS" as const };
    expect(buyerStageActions(order, stage({ status: "SUBMITTED", revisions_used: 1 }))).toMatchObject({
      canApprove: true,
      showRevisions: true,
      canRequestRevisions: true,
      revisionsLeft: 1,
    });
    expect(buyerStageActions(order, stage({ status: "SUBMITTED", revisions_used: 2 }))).toMatchObject({
      showRevisions: true,
      canRequestRevisions: false,
    });
  });

  it("у «Передачи» адопта правок нет — только подтверждение", () => {
    const actions = buyerStageActions({ ...adopt, status: "IN_PROGRESS" }, stage({ status: "SUBMITTED", revisions_limit: 0 }));
    expect(actions).toMatchObject({ canApprove: true, showRevisions: false, canRequestRevisions: false });
  });

  it("в споре и до загрузки этапа действий нет", () => {
    expect(buyerStageActions({ ...ych, status: "DISPUTE" }, stage({ status: "SUBMITTED" })).canApprove).toBe(false);
    expect(buyerStageActions({ ...ych, status: "IN_PROGRESS" }, stage({ status: "PENDING" })).canApprove).toBe(false);
  });
});

describe("artistCanUpload (FR-ORD-05)", () => {
  it("ждущий и возвращённый на правки этап — можно, на проверке и в споре — нельзя", () => {
    expect(artistCanUpload({ status: "IN_PROGRESS" }, stage({ status: "PENDING" }))).toBe(true);
    expect(artistCanUpload({ status: "IN_PROGRESS" }, stage({ status: "REVISION_REQUESTED" }))).toBe(true);
    expect(artistCanUpload({ status: "IN_PROGRESS" }, stage({ status: "SUBMITTED" }))).toBe(false);
    expect(artistCanUpload({ status: "DISPUTE" }, stage({ status: "PENDING" }))).toBe(false);
  });
});

describe("disputeAvailability (FR-ORD-11)", () => {
  const now = Date.parse("2026-11-27T12:00:00Z");
  const order = (over: Partial<Pick<OrderDetail, "status" | "dispute_available_at">>) => ({
    status: "IN_PROGRESS" as const,
    dispute_available_at: null,
    ...over,
  });

  it("момент наступил — можно открыть", () => {
    expect(disputeAvailability(order({ dispute_available_at: "2026-11-27T11:00:00Z" }), now)).toEqual({ kind: "available" });
  });
  it("момент впереди — показываем, когда станет доступен", () => {
    expect(disputeAvailability(order({ dispute_available_at: "2026-12-01T00:00:00Z" }), now)).toEqual({
      kind: "later",
      at: "2026-12-01T00:00:00Z",
    });
  });
  it("вне IN_PROGRESS спор недоступен", () => {
    expect(disputeAvailability(order({ status: "DISPUTE", dispute_available_at: "2026-11-01T00:00:00Z" }), now).kind).toBe("unavailable");
    expect(disputeAvailability(order({ status: "COMPLETED" }), now).kind).toBe("unavailable");
  });
});

describe("подписи заказа", () => {
  it("отменённый — с причиной", () => {
    expect(orderStatusLabel({ status: "CANCELLED", cancel_reason_type: "UNPAID" })).toBe("Отменён (не оплачен)");
    expect(orderStatusLabel({ status: "IN_PROGRESS", cancel_reason_type: null })).toBe("В работе");
  });
  it("этап в строке списка", () => {
    expect(stageShortLabel({ id: "s", title: "Финал", status: "SUBMITTED" })).toBe("Финал — на проверке");
    expect(stageShortLabel(null)).toBe("—");
  });
});

describe("деньги по заказу (FR-PAY-*)", () => {
  it.each([
    ["AWAITING_PAYMENT", null, "ждёт оплаты"],
    ["IN_PROGRESS", null, "удержано ЮKassa"],
    ["DISPUTE", null, "удержано ЮKassa"],
    ["COMPLETED", null, "выплачено Автору"],
    ["CANCELLED", "UNPAID", "не оплачено"],
    ["CANCELLED", "ARTIST_CANCELLED", "возвращено Клиенту"],
    ["CANCELLED", "DISPUTE_REFUND", "возвращено Клиенту"],
  ] as const)("%s %s → %s", (status, cancel_reason_type, label) => {
    expect(moneyStateLabel({ status, cancel_reason_type })).toBe(label);
  });
});

describe("действие в списке заказов (экран 07)", () => {
  const o = (status: OrderDetail["status"], over: Partial<Pick<OrderDetail, "cancel_reason_type" | "has_review">> = {}) => ({
    status,
    cancel_reason_type: null,
    has_review: false,
    ...over,
  });
  it("Клиент оплачивает и оставляет отзыв", () => {
    expect(orderListAction(o("AWAITING_PAYMENT"), "buyer")).toBe("pay");
    expect(orderListAction(o("COMPLETED"), "buyer")).toBe("review");
    expect(orderListAction(o("COMPLETED", { has_review: true }), "buyer")).toBe("open");
    expect(orderListAction(o("IN_PROGRESS"), "buyer")).toBe("open");
  });
  it("Автор не платит и не пишет отзыв — только открывает", () => {
    expect(orderListAction(o("AWAITING_PAYMENT"), "artist")).toBe("open");
    expect(orderListAction(o("COMPLETED"), "artist")).toBe("open");
  });
  it("у неоплаченного отменённого заказа действия нет", () => {
    expect(orderListAction(o("CANCELLED", { cancel_reason_type: "UNPAID" }), "buyer")).toBe("none");
    expect(orderListAction(o("CANCELLED", { cancel_reason_type: "ARTIST_CANCELLED" }), "buyer")).toBe("open");
  });
  it("бриф только у YCH и Коммишена (FR-ORD-02)", () => {
    expect(needsBrief(ych)).toBe(true);
    expect(needsBrief(adopt)).toBe(false);
  });
});

describe("основание спора в очереди Модератора (FR-ORD-11)", () => {
  it("правки без ответа или истёкший срок", () => {
    expect(disputeGroundLabel({ current_stage: { id: "s", title: "Скетч", status: "REVISION_REQUESTED" } })).toBe(
      "нет ответа на правки 7 дн",
    );
    expect(disputeGroundLabel({ current_stage: { id: "s", title: "Финал", status: "PENDING" } })).toBe("срок выполнения прошёл");
    expect(disputeGroundLabel({ current_stage: null })).toBe("срок выполнения прошёл");
  });
});
