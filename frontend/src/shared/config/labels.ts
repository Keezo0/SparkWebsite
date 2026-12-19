// Русские подписи для перечислений из openapi.yaml. Одно действие/статус называется одинаково везде.
import type {
  AvailabilityStatus,
  ContentFilter,
  DisputeStatus,
  LotCategory,
  LotSort,
  LotStatus,
  NotificationType,
  OrderCancelReason,
  OrderStatus,
  StageStatus,
  TosRights,
} from "@/shared/api/types";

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

/** Статус приёма заказов — переключатель в профиле (экран 11). */
export const AVAILABILITY_LABEL: Record<AvailabilityStatus, string> = {
  OPEN: "Открыт",
  WAITLIST: "Лист ожидания",
  CLOSED: "Закрыт",
};

/** Тот же статус в публичном профиле Автора (экран 03). */
export const AVAILABILITY_PUBLIC_LABEL: Record<AvailabilityStatus, string> = {
  OPEN: "Принимает заказы",
  WAITLIST: "Лист ожидания",
  CLOSED: "Заказы закрыты",
};

export const TOS_RIGHTS_LABEL: Record<TosRights, string> = {
  PERSONAL: "Личное использование",
  COMMERCIAL: "Коммерческое использование",
};

/** Сортировка каталога (FR-CAT-02). Порядок — как в выпадающем списке. */
export const LOT_SORT_LABEL: Record<LotSort, string> = {
  ending_soon: "Скоро заканчиваются",
  newest: "Новые",
  price_asc: "Ставка по возрастанию",
  price_desc: "Ставка по убыванию",
};

export const CONTENT_FILTER_LABEL: Record<ContentFilter, string> = {
  all: "Все",
  sfw: "SFW",
  nsfw: "NSFW",
};

/** Почему заказ отменён — в списке заказов «Отменён (не оплачен)» (экран 07). */
export const ORDER_CANCEL_REASON_LABEL: Record<OrderCancelReason, string> = {
  UNPAID: "не оплачен",
  ARTIST_CANCELLED: "Автором",
  DISPUTE_REFUND: "по спору",
};

/** Короткий статус этапа для строки списка заказов: «Финал — на проверке». */
export const STAGE_STATUS_SHORT_LABEL: Record<StageStatus, string> = {
  PENDING: "в работе",
  SUBMITTED: "на проверке",
  APPROVED: "утверждён",
  REVISION_REQUESTED: "правки",
};

/** Кнопка действия в карточке уведомления (экран 15). Нет в списке — «Открыть». */
export const NOTIFICATION_ACTION_LABEL: Partial<Record<NotificationType, string>> = {
  BID_ON_YOUR_LOT: "Перейти к лоту",
  OUTBID: "Перейти к лоту",
  AUCTION_EXTENDED: "Перейти к лоту",
  AUCTION_LOST: "Перейти к лоту",
  LOT_FINISHED: "Перейти к лоту",
  LOT_APPROVED: "Перейти к лоту",
  LOT_REJECTED: "Исправить лот",
  AUCTION_WON: "Оплатить",
  PAYMENT_REMINDER: "Оплатить",
  ORDER_PAID: "Открыть заказ",
  ORDER_CANCELLED_UNPAID: "Открыть заказ",
  STAGE_SUBMITTED: "Открыть заказ",
  REVISION_REQUESTED: "Открыть заказ",
  STAGE_APPROVED: "Открыть заказ",
  AUTO_APPROVE_REMINDER: "Открыть заказ",
  ORDER_COMPLETED: "Открыть заказ",
  ORDER_CANCELLED_BY_ARTIST: "Открыть заказ",
  DISPUTE_OPENED: "Открыть заказ",
  DISPUTE_RESOLVED: "Открыть заказ",
  REVIEW_RECEIVED: "Открыть профиль",
};
