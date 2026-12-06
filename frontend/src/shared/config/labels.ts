// Русские подписи для перечислений из openapi.yaml. Одно действие/статус называется одинаково везде.
import type { LotCategory, LotStatus, OrderStatus, StageStatus, DisputeStatus } from "@/shared/api/types";

export const CATEGORY_LABEL: Record<LotCategory, string> = {
  ADOPT: "Адопт",
  YCH: "YCH",
  COMMISSION: "Коммишен",
};

/** Подписи вкладок каталога (множественное число). */
export const CATEGORY_TAB_LABEL: Record<LotCategory, string> = {
  ADOPT: "Адопты",
  YCH: "YCH",
  COMMISSION: "Коммишены",
};

export const LOT_STATUS_LABEL: Record<LotStatus, string> = {
  DRAFT: "Черновик",
  PENDING_REVIEW: "На проверке",
  SCHEDULED: "Запланирован",
  ACTIVE: "Идёт",
  FINISHED: "Завершён",
  BOUGHT_OUT: "Выкуплен",
  CANCELLED: "Отменён",
  REJECTED: "Отклонён",
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "Ждёт оплаты",
  IN_PROGRESS: "В работе",
  COMPLETED: "Завершён",
  CANCELLED: "Отменён",
  DISPUTE: "Спор открыт",
};

export const STAGE_STATUS_LABEL: Record<StageStatus, string> = {
  PENDING: "ожидает",
  SUBMITTED: "на проверке у Клиента",
  APPROVED: "утверждён",
  REVISION_REQUESTED: "запрошены правки",
};

export const DISPUTE_STATUS_LABEL: Record<DisputeStatus, string> = {
  OPEN: "Спор открыт",
  RESOLVED_REFUND: "Деньги возвращены",
  RESOLVED_CONTINUE: "Срок продлён",
};
