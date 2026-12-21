// Обработчики MSW по контракту openapi.yaml. Ведут себя как сервер: проверяют права и бизнес-правила
// (FR-AUC-01…04, FR-PROF-05, FR-AUTH-03/04/06, FR-LOT-01…03, FR-ORD-01…12, FR-REV-01, FR-NOT-01/02)
// и меняют базу моков из data.ts. Фоновые задачи сервера (неоплата, старт торгов) моки выполняют при чтении.
import { http, HttpResponse, delay, ws } from "msw";
import type { components } from "@/shared/api/schema";
import {
  AUTO_APPROVE_MS,
  DAY,
  DISPUTE_RESOLVE_MS,
  HOUR,
  MOCK_PASSWORD,
  SERVICE_FEE_PERCENT,
  currentTos,
  db,
  disputeAvailableAt,
  effectiveStatus,
  findOrder,
  findUser,
  findUserByUsername,
  iso,
  markPaid,
  newOrder,
  nextOrderNumber,
  orderEvent,
  resetMockDb,
  toPublic,
  transaction,
  type MockLot,
  type MockOrder,
  type MockRole,
  type MockStage,
} from "./data";

type S = components["schemas"];
type Me = S["Me"];
const API = "*/api/v1";
const isTest = import.meta.env.MODE === "test";

// Правила аукциона — те же значения, что в конфигурации сервера (FR-AUC-02).
const ANTI_SNIPE_WINDOW_MS = 3 * 60_000;
const ANTI_SNIPE_EXTEND_MS = 5 * 60_000;
const ANTI_SNIPE_MAX = 3;
const REVIEW_WINDOW_MS = 24 * HOUR; // модерация лота — до 24 часов (FR-AUTH-04)

// ---------------------------------------------------------------- сессия: переживает перезагрузку в браузере
const SESSION_KEY = "spark.mock.session";
let memorySession: string | null = null;

function getSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY) ?? memorySession;
  } catch {
    return memorySession;
  }
}
function setSessionUserId(id: string | null) {
  memorySession = id;
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* node */
  }
}

/** Для тестов: чистая база и вход под ролью (или гость). */
export function resetMockSession(role: MockRole | null = null) {
  resetMockDb();
  stopSimulations();
  setSessionUserId(role ? db.roles[role] : null);
}

const error = (status: number, code: S["ErrorCode"], message: string, details: Record<string, unknown> = {}): Response =>
  HttpResponse.json<S["Error"]>({ code, message, details }, { status });
const validation = (fields: Record<string, string>) =>
  error(400, "VALIDATION_ERROR", "Проверьте выделенные поля", { fields });
const unauthorized = (): Response => error(401, "UNAUTHORIZED", "Войдите, чтобы продолжить");
const forbidden = (message = "Недостаточно прав"): Response => error(403, "FORBIDDEN", message);
const notFound = (message = "Не найдено"): Response => error(404, "NOT_FOUND", message);
const invalidState = (message: string): Response => error(409, "INVALID_STATE", message);
const noContent = () => new HttpResponse(null, { status: 204 });

const tokenFor = (user: Me) => `mock-token-${user.id}`;
const userFromToken = (token: string | null | undefined) => findUser(token?.replace(/^(Bearer )?mock-token-/, ""));

function authResponse(user: Me): S["AuthResponse"] {
  return { access_token: tokenFor(user), expires_in: 900, user };
}
const currentUser = (request: Request) => userFromToken(request.headers.get("Authorization"));

/** Список значений из query: `status=A,B` или `status=A&status=B`. */
function listParam(url: URL, name: string): string[] {
  return url.searchParams
    .getAll(name)
    .flatMap((v) => v.split(","))
    .map((v) => v.trim())
    .filter(Boolean);
}

function page<T>(items: T[], url: URL, defaultLimit: number) {
  const limit = Number(url.searchParams.get("limit") ?? defaultLimit);
  const offset = Number(url.searchParams.get("cursor") ?? 0);
  return {
    items: items.slice(offset, offset + limit),
    next_cursor: offset + limit < items.length ? String(offset + limit) : null,
  };
}

// ---------------------------------------------------------------- уведомления (FR-NOT-01/02)

/** Уведомление создаётся вместе с событием и сразу уходит в личную комнату user:{id}. */
function notify(userId: string, type: S["NotificationType"], title: string, body: string, link: string | null) {
  db.notifications.unshift({
    id: crypto.randomUUID(),
    userId,
    type,
    title,
    body,
    link,
    is_read: false,
    created_at: new Date().toISOString(),
  });
  emitRealtime(`user:${userId}`, "notification_created", { type });
}
const notifyModerators = (type: S["NotificationType"], title: string, body: string, link: string | null) =>
  db.users.filter((u) => u.is_moderator).forEach((u) => notify(u.id, type, title, body, link));

// ---------------------------------------------------------------- лоты → ответы API

function toCard(lot: MockLot, now = Date.now()): S["LotCard"] {
  const last = lot.bids.at(-1);
  return {
    id: lot.id,
    title: lot.title,
    category: lot.category,
    status: effectiveStatus(lot, now),
    preview_url: lot.previews[0] ?? null,
    artist: toPublic(findUser(lot.artistId)!),
    is_nsfw: lot.is_nsfw,
    starting_bid: lot.starting_bid,
    current_bid: last?.amount ?? null,
    buyout_price: lot.buyout_price,
    bids_count: lot.bids.length,
    starts_at: iso(lot.starts_at),
    ends_at: iso(lot.ends_at),
  };
}

const minNextBid = (lot: MockLot) => {
  const last = lot.bids.at(-1);
  return last ? last.amount + lot.min_step : lot.starting_bid;
};
const tosKey = (userId: string, lotId: string, tosId: string) => `${userId}:${lotId}:${tosId}`;

/** Заказ на победителя (FR-ORD-01). Сервер создаёт его тикером при завершении торгов, моки — при чтении. */
function ensureOrder(lot: MockLot, now = Date.now()) {
  const status = effectiveStatus(lot, now);
  const last = lot.bids.at(-1);
  if ((status !== "FINISHED" && status !== "BOUGHT_OUT") || !last) return;
  if (lot.order_id && findOrder(lot.order_id)) return;
  const order = newOrder(lot, last.bidderId, last.amount, nextOrderNumber(), Math.min(now, lot.ends_at));
  db.orders.push(order);
  lot.order_id = order.id;
}

function toDetail(lot: MockLot, viewer: Me | null): S["LotDetail"] {
  const now = Date.now();
  ensureOrder(lot, now);
  const card = toCard(lot, now);
  const last = lot.bids.at(-1);
  const tos = currentTos(lot.artistId);
  const isMine = viewer?.id === lot.artistId;
  const finished = card.status === "FINISHED" || card.status === "BOUGHT_OUT";
  const isWinner = Boolean(viewer && finished && last?.bidderId === viewer.id);
  return {
    ...card,
    description: lot.description,
    previews: lot.previews,
    preview_file_ids: isMine ? lot.previewFileIds : undefined,
    tags: lot.tags,
    min_step: lot.min_step,
    min_next_bid: minNextBid(lot),
    leader: last ? toPublic(findUser(last.bidderId)!) : null,
    extensions_count: lot.extensions_count,
    service_fee_percent: SERVICE_FEE_PERCENT,
    tos,
    my_tos_accepted: Boolean(viewer && tos && db.tosAcceptances.has(tosKey(viewer.id, lot.id, tos.id))),
    is_mine: isMine,
    submitted_at: lot.submitted_at === null ? null : iso(lot.submitted_at),
    rejection_reason: isMine || viewer?.is_moderator ? lot.rejection_reason : null,
    order_id: isMine || isWinner ? lot.order_id : null,
    server_time: new Date(now).toISOString(),
  };
}

const toMyLot = (lot: MockLot): S["MyLot"] => {
  ensureOrder(lot);
  return { ...toCard(lot), rejection_reason: lot.rejection_reason, order_id: lot.order_id };
};

function toModerationLot(lot: MockLot, viewer: Me): S["ModerationLot"] {
  const artist = findUser(lot.artistId)!;
  return {
    ...toDetail(lot, viewer),
    review_deadline: iso((lot.submitted_at ?? lot.created_at) + REVIEW_WINDOW_MS),
    artist_has_payout: artist.payout_method !== null,
  };
}

const findLot = (id: string | readonly string[] | undefined) => db.lots.find((l) => l.id === id) ?? null;
const isPublic = (lot: MockLot) => !["DRAFT", "PENDING_REVIEW", "REJECTED"].includes(lot.status);

/**
 * Ставка по правилам FR-AUC-01…04. Возвращает Response с ошибкой или null, если ставка принята.
 * Ставка на сумму выкупа работает как выкуп (FR-AUC-03).
 */
function placeBid(lot: MockLot, user: Me, amount: number): Response | null {
  const now = Date.now();
  if (lot.artistId === user.id) return error(403, "OWN_LOT", "Нельзя делать ставки на свой лот");
  const tos = currentTos(lot.artistId);
  if (!tos || !db.tosAcceptances.has(tosKey(user.id, lot.id, tos.id))) {
    return error(403, "TOS_NOT_ACCEPTED", "Примите условия Автора (ToS), чтобы сделать ставку");
  }
  if (effectiveStatus(lot, now) !== "ACTIVE") return error(409, "AUCTION_NOT_ACTIVE", "Торги по этому лоту не идут");
  if (lot.bids.at(-1)?.bidderId === user.id) return error(409, "ALREADY_LEADER", "Вы уже лидер торгов");
  const min = minNextBid(lot);
  if (amount < min) {
    return error(409, "STALE_PRICE", "Пока вы думали, ставку перебили", {
      current_bid: lot.bids.at(-1)?.amount ?? lot.starting_bid,
      min_next_bid: min,
      ends_at: iso(lot.ends_at),
    } satisfies S["StalePriceDetails"]);
  }

  const buyout = lot.buyout_price !== null && amount >= lot.buyout_price;
  lot.bids.push({
    id: crypto.randomUUID(),
    bidderId: user.id,
    amount: buyout ? lot.buyout_price! : amount,
    created_at: iso(now),
  });
  if (buyout) {
    lot.status = "BOUGHT_OUT";
    lot.ends_at = now;
    ensureOrder(lot, now);
    emitRealtime(`lot:${lot.id}`, "auction_bought_out", { current_bid: lot.buyout_price });
    return null;
  }
  // Анти-снайпинг (FR-AUC-02).
  if (lot.ends_at - now < ANTI_SNIPE_WINDOW_MS && lot.extensions_count < ANTI_SNIPE_MAX) {
    lot.ends_at += ANTI_SNIPE_EXTEND_MS;
    lot.extensions_count += 1;
    emitRealtime(`lot:${lot.id}`, "time_extended", { ends_at: iso(lot.ends_at) });
  }
  emitRealtime(`lot:${lot.id}`, "bid_placed", { current_bid: amount });
  return null;
}

/** Для тестов: ставка «другого участника» в обход интерфейса. */
export function mockPlaceBid(lotId: string, role: MockRole, amount?: number) {
  const lot = findLot(lotId)!;
  const user = findUser(db.roles[role])!;
  const tos = currentTos(lot.artistId);
  if (tos) db.tosAcceptances.add(tosKey(user.id, lot.id, tos.id));
  return placeBid(lot, user, amount ?? minNextBid(lot));
}

// ---------------------------------------------------------------- создание и проверка лота (FR-LOT-01)

const MIN_DURATION_MS = HOUR;
const MAX_DURATION_MS = 14 * DAY;

function lotInputErrors(body: Partial<S["LotInput"]>): Record<string, string> {
  const f: Record<string, string> = {};
  if (!body.category || !["ADOPT", "YCH", "COMMISSION"].includes(body.category)) f.category = "Выберите категорию";
  if (!body.title?.trim()) f.title = "Введите название";
  else if (body.title.length > 100) f.title = "Не больше 100 символов";
  if ((body.description?.length ?? 0) > 3000) f.description = "Не больше 3000 символов";
  if ((body.preview_file_ids?.length ?? 0) > 6) f.preview_file_ids = "Не больше 6 превью";
  if ((body.tags?.length ?? 0) > 10) f.tags = "Не больше 10 тегов";
  else if (body.tags?.some((t) => t.length > 30)) f.tags = "Тег — не длиннее 30 символов";
  if (body.buyout_price != null && body.starting_bid !== undefined && body.buyout_price <= body.starting_bid) {
    f.buyout_price = "Цена выкупа должна быть больше стартовой ставки";
  }
  if (body.starts_at && body.ends_at) {
    const duration = Date.parse(body.ends_at) - Date.parse(body.starts_at);
    if (duration < MIN_DURATION_MS || duration > MAX_DURATION_MS) f.ends_at = "Длительность торгов — от 1 часа до 14 суток";
  }
  return f;
}

/** Полнота лота перед модерацией: черновик можно сохранять неполным, отправить — нет (openapi.yaml, LotInput). */
function lotSubmitErrors(lot: MockLot): Record<string, string> {
  const f: Record<string, string> = {};
  if (!lot.description.trim()) f.description = "Опишите, что входит в работу";
  if (lot.previewFileIds.length < 1) f.preview_file_ids = "Добавьте хотя бы одно превью";
  if (lot.starting_bid <= 0) f.starting_bid = "Укажите стартовую ставку";
  if (lot.min_step <= 0) f.min_step = "Укажите минимальный шаг";
  return f;
}

function applyLotInput(lot: MockLot, body: S["LotInput"]) {
  lot.category = body.category;
  lot.title = body.title.trim();
  if (body.description !== undefined) lot.description = body.description;
  if (body.preview_file_ids !== undefined) {
    lot.previewFileIds = body.preview_file_ids;
    lot.previews = body.preview_file_ids.map((id) => db.files.get(id)?.url ?? "");
  }
  if (body.tags !== undefined) lot.tags = body.tags;
  if (body.is_nsfw !== undefined) lot.is_nsfw = body.is_nsfw;
  if (body.starting_bid !== undefined) lot.starting_bid = body.starting_bid;
  if (body.min_step !== undefined) lot.min_step = body.min_step;
  if (body.buyout_price !== undefined) lot.buyout_price = body.buyout_price;
  if (body.starts_at) lot.starts_at = Date.parse(body.starts_at);
  if (body.ends_at) lot.ends_at = Date.parse(body.ends_at);
}

// ---------------------------------------------------------------- заказы → ответы API

/** Фоновые задачи сервера (SPEC 6.5), выполняемые моками при чтении: неоплата 24 ч → CANCELLED. */
function runOrderTimers(now = Date.now()) {
  for (const o of db.orders) {
    if (o.status === "AWAITING_PAYMENT" && o.payment_deadline <= now) {
      o.status = "CANCELLED";
      o.cancel_reason_type = "UNPAID";
      o.events.push(orderEvent(null, "Не оплачен за 24 часа — заказ отменён", now, "AWAITING_PAYMENT", "CANCELLED"));
      const buyer = findUser(o.buyerId);
      if (buyer) buyer.unpaid_count += 1;
    }
  }
}

const activeMockStage = (o: MockOrder): MockStage | null => o.stages.find((s) => s.status !== "APPROVED") ?? null;

function toOrderSummary(o: MockOrder): S["OrderSummary"] {
  const stage = o.status === "IN_PROGRESS" || o.status === "DISPUTE" ? activeMockStage(o) : null;
  return {
    id: o.id,
    number: o.number,
    lot: o.lot,
    status: o.status,
    cancel_reason_type: o.cancel_reason_type,
    buyer: toPublic(findUser(o.buyerId)!),
    artist: toPublic(findUser(o.artistId)!),
    amount: o.amount,
    service_fee: o.service_fee,
    total: o.amount + o.service_fee,
    current_stage: stage ? { id: stage.id, title: stage.title, status: stage.status } : null,
    payment_deadline: iso(o.payment_deadline),
    has_review: o.review !== null,
    created_at: iso(o.created_at),
  };
}

function toStage(o: MockOrder, s: MockStage): S["Stage"] {
  const autoApprove = s.status === "SUBMITTED" && o.status === "IN_PROGRESS" && s.submitted_at !== null;
  return {
    id: s.id,
    stage_order: s.stage_order,
    title: s.title,
    status: s.status,
    revisions_used: s.revisions_used,
    revisions_limit: s.revisions_limit,
    is_final: s.is_final,
    file: s.file,
    note: s.note,
    version: s.version,
    submitted_at: s.submitted_at === null ? null : iso(s.submitted_at),
    auto_approve_at: autoApprove ? iso(s.submitted_at! + AUTO_APPROVE_MS) : null,
    revisions: s.revisions,
  };
}

function toDispute(o: MockOrder, d: MockOrder["disputes"][number]): S["Dispute"] {
  return {
    id: d.id,
    order_id: o.id,
    status: d.status,
    opened_by: toPublic(findUser(d.openedById)!),
    reason: d.reason,
    attachments: d.attachments,
    artist_reply: d.artist_reply,
    resolution_comment: d.resolution_comment,
    extend_days: d.extend_days,
    resolve_deadline: iso(d.created_at + DISPUTE_RESOLVE_MS),
    created_at: iso(d.created_at),
    resolved_at: d.resolved_at === null ? null : iso(d.resolved_at),
  };
}

type OrderRoleView = S["OrderDetail"]["my_role"];
function orderRole(o: MockOrder, me: Me): OrderRoleView | null {
  if (o.buyerId === me.id) return "buyer";
  if (o.artistId === me.id) return "artist";
  return me.is_moderator ? "moderator" : null;
}

function toOrderDetail(o: MockOrder, role: OrderRoleView): S["OrderDetail"] {
  const open = o.disputes.find((d) => d.status === "OPEN") ?? null;
  const available = disputeAvailableAt(o);
  return {
    ...toOrderSummary(o),
    my_role: role,
    tos: o.tos,
    brief: o.brief,
    work_deadline: o.work_deadline === null ? null : iso(o.work_deadline),
    cancel_reason: o.cancel_reason,
    stages: o.stages.map((s) => toStage(o, s)),
    events: o.events.map((e) => ({
      id: e.id,
      actor: e.actorId ? toPublic(findUser(e.actorId)!) : null,
      from_status: e.from_status,
      to_status: e.to_status,
      title: e.title,
      created_at: iso(e.created_at),
    })),
    transactions: o.transactions,
    dispute: open ? toDispute(o, open) : null,
    disputes_history: o.disputes.filter((d) => d.status !== "OPEN").map((d) => toDispute(o, d)),
    dispute_available_at: available === null ? null : iso(available),
    review: o.review,
    server_time: new Date().toISOString(),
  };
}

/** Заказ для участника или Модератора; остальным — 404, как требует FR-ORD-09. */
function loadOrder(request: Request, id: string | readonly string[] | undefined) {
  const me = currentUser(request);
  if (!me) return { failure: unauthorized() } as const;
  runOrderTimers();
  const order = findOrder(id);
  const role = order ? orderRole(order, me) : null;
  if (!order || !role) return { failure: notFound("Заказ не найден") } as const;
  return { me, order, role } as const;
}

const orderLink = (o: MockOrder) => `/orders/${o.id}`;
const lotTitle = (o: MockOrder) => `«${o.lot.title}»`;

/** Смена статуса заказа: журнал order_events и событие в комнату order:{id} (FR-ORD-10, SPEC 6.4). */
function setOrderStatus(o: MockOrder, to: S["OrderStatus"], actorId: string | null, title: string) {
  o.events.push(orderEvent(actorId, title, Date.now(), o.status, to));
  o.status = to;
  emitRealtime(`order:${o.id}`, "order_status_changed", { status: to });
}

const respondOrder = (o: MockOrder, role: OrderRoleView, status = 200) =>
  HttpResponse.json<S["OrderDetail"]>(toOrderDetail(o, role), { status });

// ---------------------------------------------------------------- real-time (SPEC 6.4)

interface WsClient {
  id: string;
  send: (data: string) => void;
}
const rooms = new Map<string, Map<string, WsClient>>();

export function emitRealtime(room: string, type: S["RealtimeEventType"], data?: Record<string, unknown>) {
  const event: S["RealtimeEvent"] = { type, room, at: new Date().toISOString(), data };
  rooms.get(room)?.forEach((c) => c.send(JSON.stringify(event)));
}

// В браузере на моках «Мира» иногда перебивает ставку — чтобы было видно real-time без второго окна.
const simulations = new Map<string, ReturnType<typeof setInterval>>();
let simulationsEnabled = true;
function startSimulation(room: string) {
  if (isTest || !simulationsEnabled || simulations.has(room) || !room.startsWith("lot:")) return;
  const lot = findLot(room.slice(4));
  if (!lot) return;
  simulations.set(
    room,
    setInterval(() => {
      const mira = findUser(db.roles.mira)!;
      if (effectiveStatus(lot) !== "ACTIVE" || lot.bids.at(-1)?.bidderId === mira.id || Math.random() < 0.5) return;
      const next = minNextBid(lot);
      if (lot.buyout_price !== null && next >= lot.buyout_price) return;
      mockPlaceBid(lot.id, "mira", next);
    }, 20_000),
  );
}
function stopSimulations(room?: string) {
  for (const [key, id] of simulations) {
    if (!room || key === room) {
      clearInterval(id);
      simulations.delete(key);
    }
  }
}

/** Для сквозных тестов: выключить «Миру», чтобы ставку теста никто не перебил. */
export function setMockSimulations(enabled: boolean) {
  simulationsEnabled = enabled;
  if (!enabled) stopSimulations();
}

/**
 * Для сквозных тестов и демо: торги заканчиваются прямо сейчас (как будто сработал тикер FR-AUC-05).
 * Лидер становится победителем, создаётся заказ (FR-ORD-01), победителю — уведомление.
 * Возвращает id заказа или null, если ставок не было.
 */
export function mockFinishAuction(lotId: string): string | null {
  const lot = findLot(lotId);
  if (!lot) throw new Error(`Лот ${lotId} не найден`);
  stopSimulations(`lot:${lotId}`);
  lot.ends_at = Math.min(lot.ends_at, Date.now() - 1000);
  ensureOrder(lot);
  const winner = lot.bids.at(-1);
  if (winner && lot.order_id) {
    notify(winner.bidderId, "AUCTION_WON", "Вы выиграли аукцион", `«${lot.title}» — оплатите в течение 24 часов, иначе заказ отменится.`, `/checkout/${lot.order_id}`);
  }
  emitRealtime(`lot:${lotId}`, "auction_finished");
  return lot.order_id;
}

const realtime = ws.link(/\/api\/v1\/ws/);

const realtimeHandler = realtime.addEventListener("connection", ({ client }) => {
  const user = userFromToken(client.url.searchParams.get("access_token"));
  const joined = new Set<string>();
  const join = (room: string) => {
    if (!rooms.has(room)) rooms.set(room, new Map());
    rooms.get(room)!.set(client.id, client);
    joined.add(room);
    startSimulation(room);
  };
  const leave = (room: string) => {
    rooms.get(room)?.delete(client.id);
    joined.delete(room);
    if (!rooms.get(room)?.size) stopSimulations(room);
  };
  if (user) join(`user:${user.id}`);

  client.addEventListener("message", (event) => {
    if (typeof event.data !== "string") return;
    try {
      const msg = JSON.parse(event.data) as S["RealtimeClientMessage"];
      // Гость — только lot:{id}; user:{id} — только своя комната; order:{id} — участникам (здесь упрощено).
      const allowed =
        msg.room.startsWith("lot:") || (user && (msg.room.startsWith("order:") || msg.room === `user:${user.id}`));
      if (msg.action === "subscribe" && allowed) join(msg.room);
      if (msg.action === "unsubscribe") leave(msg.room);
    } catch {
      /* мусор игнорируем, как и сервер */
    }
  });
  client.addEventListener("close", () => [...joined].forEach(leave));
});

// ---------------------------------------------------------------- файлы (SPEC 6.6)

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MB = 1024 * 1024;
const PRIVATE_PURPOSES: S["FilePurpose"][] = ["BRIEF_REFERENCE", "STAGE_FILE", "REVISION_ATTACHMENT", "DISPUTE_ATTACHMENT"];
const fileLimits: Record<S["FilePurpose"], { types: string[]; max: number }> = {
  AVATAR: { types: IMAGE_TYPES, max: 20 * MB },
  BANNER: { types: IMAGE_TYPES, max: 20 * MB },
  PORTFOLIO: { types: IMAGE_TYPES, max: 20 * MB },
  LOT_PREVIEW: { types: IMAGE_TYPES, max: 20 * MB },
  BRIEF_REFERENCE: { types: IMAGE_TYPES, max: 10 * MB },
  STAGE_FILE: { types: IMAGE_TYPES, max: 20 * MB },
  REVISION_ATTACHMENT: { types: IMAGE_TYPES, max: 10 * MB },
  DISPUTE_ATTACHMENT: { types: IMAGE_TYPES, max: 10 * MB },
};

interface Upload {
  fields: Record<string, string>;
  /** blob есть только в браузере — для превью через createObjectURL */
  file: { name: string; type: string; size: number; blob: Blob | null } | null;
}

/**
 * Разбор multipart/form-data. В браузере — request.formData(); под Vitest + jsdom undici не может создать
 * File при разборе, поэтому части читаются вручную (мокам нужны только имя, тип и размер файла).
 */
async function readUpload(request: Request): Promise<Upload> {
  const result: Upload = { fields: {}, file: null };
  try {
    const form = await request.clone().formData();
    form.forEach((value, key) => {
      if (typeof value === "string") result.fields[key] = value;
      else if (key === "file") result.file = { name: value.name, type: value.type, size: value.size, blob: value };
    });
    return result;
  } catch {
    const boundary = /boundary=(.+)$/.exec(request.headers.get("content-type") ?? "")?.[1];
    if (!boundary) return result;
    const text = new TextDecoder("latin1").decode(await request.arrayBuffer());
    for (const part of text.split(`--${boundary}`)) {
      const sep = part.indexOf("\r\n\r\n");
      const head = sep < 0 ? "" : part.slice(0, sep);
      const name = /name="([^"]*)"/.exec(head)?.[1];
      if (!name) continue;
      const body = part.slice(sep + 4).replace(/\r\n$/, "");
      const filename = /filename="([^"]*)"/.exec(head)?.[1];
      if (filename === undefined) result.fields[name] = body;
      else {
        const type = /content-type:\s*(\S+)/i.exec(head)?.[1] ?? "";
        result.file = { name: filename, type, size: body.length, blob: null };
      }
    }
    return result;
  }
}

function objectUrl(file: Blob | null, id: string): string {
  try {
    if (file && typeof URL.createObjectURL === "function") return URL.createObjectURL(file);
  } catch {
    /* jsdom не умеет createObjectURL */
  }
  return `blob:mock/${id}`;
}

// ---------------------------------------------------------------- профиль

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;
const WALLET_RE = /^41001[0-9]{6,15}$/;

function maskWallet(wallet: string) {
  return `${wallet.slice(0, 4)} •••• ${wallet.slice(-4)}`;
}

function artistProfile(user: Me): S["ArtistProfile"] {
  const reviews = db.reviews[user.id] ?? [];
  const rating = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;
  return {
    ...toPublic(user),
    bio: user.bio,
    banner_url: user.banner_url,
    availability: user.availability,
    rating,
    reviews_count: reviews.length,
    completed_orders_count: db.orders.filter((o) => o.artistId === user.id && o.status === "COMPLETED").length + 3,
    unpaid_count: user.unpaid_count,
  };
}

const requireModerator = (request: Request) => {
  const me = currentUser(request);
  if (!me) return { failure: unauthorized() } as const;
  if (!me.is_moderator) return { failure: forbidden("Раздел доступен только Модератору") } as const;
  return { me } as const;
};

export const handlers = [
  realtimeHandler,

  http.get(`${API}/healthz`, () => HttpResponse.json({ status: "ok" as const })),

  // ---- auth
  http.post(`${API}/auth/login`, async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as S["LoginRequest"];
    const user = db.users.find((u) => u.email === body.email.trim().toLowerCase());
    if (!user || body.password !== MOCK_PASSWORD) return error(401, "INVALID_CREDENTIALS", "Неверный email или пароль");
    setSessionUserId(user.id);
    return HttpResponse.json(authResponse(user));
  }),
  http.post(`${API}/auth/register`, async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as S["RegisterRequest"];
    const email = body.email.trim().toLowerCase();
    const fields: Record<string, string> = {};
    if (!USERNAME_RE.test(body.username)) fields.username = "3–30 символов: a–z, 0–9, _";
    if (body.password.length < 8) fields.password = "Не менее 8 символов";
    if (Object.keys(fields).length) return validation(fields);
    if (db.users.some((u) => u.email === email)) {
      return error(409, "EMAIL_TAKEN", "Этот email уже зарегистрирован — войдите или используйте другой");
    }
    if (findUserByUsername(body.username)) return error(409, "USERNAME_TAKEN", "Этот username уже занят");
    const user: Me = {
      id: crypto.randomUUID(),
      email,
      username: body.username,
      display_name: body.username,
      bio: "",
      avatar_url: null,
      banner_url: null,
      availability: "OPEN",
      is_moderator: false,
      email_verified: false, // письмо со ссылкой уходит после регистрации (FR-NOT-06)
      email_notifications: true,
      payout_method: null,
      payout_display: null,
      has_tos: false,
      unpaid_count: 0,
      created_at: new Date().toISOString(),
    };
    db.users.push(user);
    setSessionUserId(user.id);
    return HttpResponse.json(authResponse(user), { status: 201 });
  }),
  http.post(`${API}/auth/refresh`, () => {
    const user = findUser(getSessionUserId());
    return user ? HttpResponse.json(authResponse(user)) : unauthorized();
  }),
  http.post(`${API}/auth/logout`, () => {
    setSessionUserId(null);
    return noContent();
  }),
  // Токены в моках: «expired…» — истёк, «invalid…» или пустой — недействителен, остальные — подтверждают
  // email текущего пользователя (на сервере токен сам указывает на пользователя).
  http.post(`${API}/auth/verify-email`, async ({ request }) => {
    await delay(200);
    const { token } = (await request.json()) as { token: string };
    if (token.startsWith("expired")) {
      return error(400, "TOKEN_EXPIRED", "Ссылка устарела: она действует 24 часа после регистрации");
    }
    if (!token || token.startsWith("invalid")) return error(400, "TOKEN_INVALID", "Ссылка недействительна");
    const user = findUser(getSessionUserId());
    if (user) user.email_verified = true;
    db.verifiedTokens.add(token);
    return noContent();
  }),

  // ---- me
  http.get(`${API}/me`, ({ request }) => {
    const me = currentUser(request);
    return me ? HttpResponse.json(me) : unauthorized();
  }),
  http.patch(`${API}/me`, async ({ request }) => {
    await delay(300);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const body = (await request.json()) as S["UpdateMeRequest"];
    const fields: Record<string, string> = {};
    if (body.display_name !== undefined && (body.display_name.trim().length < 1 || body.display_name.length > 50)) {
      fields.display_name = "От 1 до 50 символов";
    }
    if (body.username !== undefined && !USERNAME_RE.test(body.username)) fields.username = "3–30 символов: a–z, 0–9, _";
    if (body.bio !== undefined && body.bio.length > 500) fields.bio = "Не больше 500 символов";
    if (body.payout?.method === "YOOMONEY" && !WALLET_RE.test(body.payout.yoomoney_wallet ?? "")) {
      fields["payout.yoomoney_wallet"] = "Номер кошелька начинается с 41001 и содержит 11–20 цифр";
    }
    if (body.payout?.method === "CARD" && !body.payout.card_synonym) fields["payout.card_synonym"] = "Привяжите карту в виджете";
    if (Object.keys(fields).length) return validation(fields);
    if (body.username && body.username !== me.username && findUserByUsername(body.username)) {
      return error(409, "USERNAME_TAKEN", "Этот username уже занят");
    }

    if (body.display_name !== undefined) me.display_name = body.display_name.trim();
    if (body.username !== undefined) me.username = body.username;
    if (body.bio !== undefined) me.bio = body.bio;
    if (body.availability !== undefined) me.availability = body.availability;
    if (body.email_notifications !== undefined) me.email_notifications = body.email_notifications;
    if (body.avatar_file_id) me.avatar_url = db.files.get(body.avatar_file_id)?.url ?? me.avatar_url;
    if (body.banner_file_id) me.banner_url = db.files.get(body.banner_file_id)?.url ?? me.banner_url;
    if (body.payout?.method === "CARD") {
      me.payout_method = "CARD";
      me.payout_display = "•••• 4242";
    }
    if (body.payout?.method === "YOOMONEY") {
      me.payout_method = "YOOMONEY";
      me.payout_display = maskWallet(body.payout.yoomoney_wallet!);
    }
    return HttpResponse.json(me);
  }),
  http.get(`${API}/me/lots`, async ({ request }) => {
    await delay(200);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const url = new URL(request.url);
    const statuses = listParam(url, "status");
    const now = Date.now();
    const items = db.lots
      .filter((l) => l.artistId === me.id)
      .filter((l) => !statuses.length || statuses.includes(effectiveStatus(l, now)))
      .sort((a, b) => b.created_at - a.created_at)
      .map(toMyLot);
    return HttpResponse.json<S["MyLotPage"]>(page(items, url, 20));
  }),

  // ---- portfolio (FR-PROF-02)
  http.get(`${API}/me/portfolio`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    return HttpResponse.json<S["PortfolioPage"]>(page(db.portfolio[me.id] ?? [], new URL(request.url), 24));
  }),
  http.post(`${API}/me/portfolio`, async ({ request }) => {
    await delay(250);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const body = (await request.json()) as S["PortfolioItemInput"];
    const fields: Record<string, string> = {};
    const file = db.files.get(body.file_id);
    if (!file) fields.file_id = "Загрузите изображение";
    if (!body.title?.trim()) fields.title = "Введите название";
    else if (body.title.length > 100) fields.title = "Не больше 100 символов";
    if ((body.tags?.length ?? 0) > 10) fields.tags = "Не больше 10 тегов";
    if (Object.keys(fields).length) return validation(fields);
    const item: S["PortfolioItem"] = {
      id: crypto.randomUUID(),
      image_url: file!.url,
      title: body.title.trim(),
      tags: body.tags ?? [],
      is_nsfw: body.is_nsfw ?? false,
      lot_id: body.lot_id ?? null,
      created_at: new Date().toISOString(),
    };
    (db.portfolio[me.id] ??= []).unshift(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.patch(`${API}/me/portfolio/:itemId`, async ({ request, params }) => {
    await delay(200);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const item = db.portfolio[me.id]?.find((i) => i.id === params.itemId);
    if (!item) return notFound("Работа не найдена");
    const body = (await request.json()) as S["PortfolioItemPatch"];
    if (body.title !== undefined && !body.title.trim()) return validation({ title: "Введите название" });
    if ((body.tags?.length ?? 0) > 10) return validation({ tags: "Не больше 10 тегов" });
    if (body.title !== undefined) item.title = body.title.trim();
    if (body.tags !== undefined) item.tags = body.tags;
    if (body.is_nsfw !== undefined) item.is_nsfw = body.is_nsfw;
    if (body.lot_id !== undefined) item.lot_id = body.lot_id;
    return HttpResponse.json(item);
  }),
  http.delete(`${API}/me/portfolio/:itemId`, ({ request, params }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    const list = db.portfolio[me.id] ?? [];
    if (!list.some((i) => i.id === params.itemId)) return notFound("Работа не найдена");
    db.portfolio[me.id] = list.filter((i) => i.id !== params.itemId);
    return noContent();
  }),

  // ---- ToS (FR-PROF-04): каждое сохранение — новая версия
  http.get(`${API}/me/tos`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    return HttpResponse.json<S["TosVersion"][]>(db.tos[me.id] ?? []);
  }),
  http.post(`${API}/me/tos`, async ({ request }) => {
    await delay(250);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const body = (await request.json()) as S["TosInput"];
    const fields: Record<string, string> = {};
    if (!Number.isInteger(body.turnaround_days) || body.turnaround_days < 1 || body.turnaround_days > 90) {
      fields.turnaround_days = "От 1 до 90 дней";
    }
    if (!Number.isInteger(body.revisions_per_stage) || body.revisions_per_stage < 0 || body.revisions_per_stage > 20) {
      fields.revisions_per_stage = "От 0 до 20 правок";
    }
    if (!body.text?.trim()) fields.text = "Опишите условия";
    else if (body.text.length > 5000) fields.text = "Не больше 5000 символов";
    if (Object.keys(fields).length) return validation(fields);
    const versions = (db.tos[me.id] ??= []);
    const tos: S["TosVersion"] = {
      id: crypto.randomUUID(),
      version: (versions[0]?.version ?? 0) + 1,
      turnaround_days: body.turnaround_days,
      revisions_per_stage: body.revisions_per_stage,
      rights: body.rights,
      text: body.text,
      created_at: new Date().toISOString(),
    };
    versions.unshift(tos);
    me.has_tos = true;
    return HttpResponse.json(tos, { status: 201 });
  }),

  // ---- files
  http.post(`${API}/files`, async ({ request }) => {
    await delay(300);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const { fields, file } = await readUpload(request);
    const purpose = fields.purpose as S["FilePurpose"] | undefined;
    if (!file || !purpose || !fileLimits[purpose]) return validation({ file: "Выберите файл" });
    const isPrivate = PRIVATE_PURPOSES.includes(purpose);
    const orderIdParam = fields.order_id;
    if (isPrivate) {
      const order = typeof orderIdParam === "string" ? findOrder(orderIdParam) : null;
      if (!order || !orderRole(order, me)) return notFound("Заказ не найден");
    }
    let limits = fileLimits[purpose];
    if (purpose === "STAGE_FILE") {
      const stageId = fields.stage_id;
      const order = findOrder(String(orderIdParam));
      const stage = order?.stages.find((s) => s.id === stageId);
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      // Финал и «Передача»: ещё ZIP и PSD до 100 МБ (FR-ORD-05).
      if (stage?.is_final && ["zip", "psd"].includes(ext)) limits = { types: [file.type], max: 100 * MB };
    }
    if (!limits.types.includes(file.type)) {
      return error(400, "FILE_TYPE_NOT_ALLOWED", "Подходят только изображения JPG, PNG или WebP");
    }
    if (file.size > limits.max) return error(400, "FILE_TOO_LARGE", `Файл больше ${Math.round(limits.max / MB)} МБ`);
    const id = crypto.randomUUID();
    const ref: S["FileRef"] = {
      id,
      url: objectUrl(file.blob, id),
      url_expires_at: isPrivate ? iso(Date.now() + 15 * 60_000) : null,
      content_type: file.type || "application/octet-stream",
      size: file.size,
      visibility: isPrivate ? "PRIVATE" : "PUBLIC",
      original_name: file.name,
    };
    db.files.set(id, ref);
    return HttpResponse.json(ref, { status: 201 });
  }),

  // ---- lots
  http.get(`${API}/lots`, async ({ request }) => {
    await delay(250);
    const url = new URL(request.url);
    const p = url.searchParams;
    const now = Date.now();
    const category = p.get("category");
    const q = p.get("q")?.trim().toLowerCase();
    const sort = (p.get("sort") ?? "ending_soon") as S["LotSort"];
    const priceMin = p.has("price_min") ? Number(p.get("price_min")) : null;
    const priceMax = p.has("price_max") ? Number(p.get("price_max")) : null;
    const hasBuyout = p.get("has_buyout") === "true";
    const tags = (p.get("tags") ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    const content = (p.get("content") ?? "all") as S["ContentFilter"];
    const artist = p.get("artist");

    const price = (l: S["LotCard"]) => l.current_bid ?? l.starting_bid;
    let items = db.lots
      .filter((l) => ["ACTIVE", "SCHEDULED"].includes(effectiveStatus(l, now)))
      .filter((l) => !tags.length || tags.every((t) => l.tags.includes(t)))
      .map((l) => toCard(l, now));
    if (category) items = items.filter((l) => l.category === category);
    if (artist) items = items.filter((l) => l.artist.username === artist);
    if (q) items = items.filter((l) => l.title.toLowerCase().includes(q) || l.artist.username.includes(q));
    if (priceMin !== null) items = items.filter((l) => price(l) >= priceMin);
    if (priceMax !== null) items = items.filter((l) => price(l) <= priceMax);
    if (hasBuyout) items = items.filter((l) => l.buyout_price !== null);
    if (content !== "all") items = items.filter((l) => l.is_nsfw === (content === "nsfw"));
    items.sort((a, b) => {
      switch (sort) {
        case "newest":
          return Date.parse(b.starts_at) - Date.parse(a.starts_at);
        case "price_asc":
          return price(a) - price(b);
        case "price_desc":
          return price(b) - price(a);
        default:
          return Date.parse(a.ends_at) - Date.parse(b.ends_at);
      }
    });

    return HttpResponse.json<S["LotPage"]>({
      ...page(items, url, 24),
      total: items.length,
      server_time: new Date(now).toISOString(),
    });
  }),
  http.post(`${API}/lots`, async ({ request }) => {
    await delay(250);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const body = (await request.json()) as S["LotInput"];
    const fields = lotInputErrors(body);
    if (Object.keys(fields).length) return validation(fields);
    const now = Date.now();
    const lot: MockLot = {
      id: crypto.randomUUID(),
      title: "",
      category: body.category,
      status: "DRAFT",
      artistId: me.id,
      description: "",
      previews: [],
      previewFileIds: [],
      tags: [],
      is_nsfw: false,
      starting_bid: 0,
      min_step: 0,
      buyout_price: null,
      starts_at: now + HOUR,
      ends_at: now + DAY,
      extensions_count: 0,
      bids: [],
      order_id: null,
      submitted_at: null,
      rejection_reason: null,
      created_at: now,
    };
    applyLotInput(lot, body);
    db.lots.push(lot);
    return HttpResponse.json(toDetail(lot, me), { status: 201 });
  }),
  http.get(`${API}/lots/:lotId`, async ({ request, params }) => {
    await delay(200);
    const lot = findLot(params.lotId);
    const me = currentUser(request);
    if (!lot || (!isPublic(lot) && me?.id !== lot.artistId && !me?.is_moderator)) return notFound("Лот не найден");
    return HttpResponse.json(toDetail(lot, me));
  }),
  http.patch(`${API}/lots/:lotId`, async ({ request, params }) => {
    await delay(250);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const lot = findLot(params.lotId);
    if (!lot || lot.artistId !== me.id) return notFound("Лот не найден");
    // После одобрения лот не редактируется (FR-LOT-03); отклонённый при правке возвращается в черновик.
    if (lot.status !== "DRAFT" && lot.status !== "REJECTED") {
      return invalidState("Лот уже на модерации или одобрен — изменить его нельзя, можно только отменить");
    }
    const body = (await request.json()) as S["LotInput"];
    const fields = lotInputErrors(body);
    if (Object.keys(fields).length) return validation(fields);
    applyLotInput(lot, body);
    lot.status = "DRAFT";
    return HttpResponse.json(toDetail(lot, me));
  }),
  http.post(`${API}/lots/:lotId/submit`, async ({ request, params }) => {
    await delay(250);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const lot = findLot(params.lotId);
    if (!lot || lot.artistId !== me.id) return notFound("Лот не найден");
    if (lot.status !== "DRAFT") return invalidState("Отправить на модерацию можно только черновик");
    // FR-AUTH-03: без ToS и способа выплат лот на модерацию не уходит.
    if (!currentTos(me.id)) return error(409, "TOS_REQUIRED", "Заполните условия (ToS) — без них лот не отправить на модерацию");
    if (!me.payout_method) return error(409, "PAYOUT_REQUIRED", "Привяжите способ выплат — без него лот не отправить на модерацию");
    const fields = { ...lotSubmitErrors(lot), ...lotInputErrors({ ...lot, starts_at: iso(lot.starts_at), ends_at: iso(lot.ends_at) }) };
    if (Object.keys(fields).length) return validation(fields);
    lot.status = "PENDING_REVIEW";
    lot.submitted_at = Date.now();
    lot.rejection_reason = null;
    return HttpResponse.json(toDetail(lot, me));
  }),
  http.post(`${API}/lots/:lotId/cancel`, async ({ request, params }) => {
    await delay(200);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const lot = findLot(params.lotId);
    if (!lot || lot.artistId !== me.id) return notFound("Лот не найден");
    const status = effectiveStatus(lot);
    if (!["DRAFT", "PENDING_REVIEW", "SCHEDULED", "ACTIVE"].includes(status)) {
      return invalidState("Этот лот уже нельзя отменить");
    }
    if (lot.bids.length > 0) return error(409, "HAS_BIDS", "На лот уже есть ставки — отменить его нельзя");
    lot.status = "CANCELLED";
    return HttpResponse.json(toDetail(lot, me));
  }),
  http.get(`${API}/lots/:lotId/bids`, ({ request, params }) => {
    const lot = findLot(params.lotId);
    if (!lot || !isPublic(lot)) return notFound("Лот не найден");
    const bids = [...lot.bids].reverse().map<S["Bid"]>((b) => ({
      id: b.id,
      bidder: toPublic(findUser(b.bidderId)!),
      amount: b.amount,
      created_at: b.created_at,
    }));
    return HttpResponse.json<S["BidPage"]>(page(bids, new URL(request.url), 20));
  }),
  http.post(`${API}/lots/:lotId/tos-accept`, async ({ request, params }) => {
    await delay(200);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const lot = findLot(params.lotId);
    if (!lot || !isPublic(lot)) return notFound("Лот не найден");
    const { tos_version_id } = (await request.json()) as { tos_version_id: string };
    const tos = currentTos(lot.artistId);
    if (!tos || tos.id !== tos_version_id) {
      return error(409, "TOS_OUTDATED", "Автор обновил условия — прочитайте новую версию и примите её");
    }
    db.tosAcceptances.add(tosKey(me.id, lot.id, tos.id));
    return noContent();
  }),
  http.post(`${API}/lots/:lotId/bids`, async ({ request, params }) => {
    await delay(300);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const lot = findLot(params.lotId);
    if (!lot || !isPublic(lot)) return notFound("Лот не найден");
    const { amount } = (await request.json()) as S["BidRequest"];
    if (!Number.isInteger(amount) || amount <= 0) return validation({ amount: "Введите сумму в рублях" });
    const failure = placeBid(lot, me, amount);
    if (failure) return failure;
    const bid = lot.bids.at(-1)!;
    return HttpResponse.json<S["BidResult"]>(
      { bid: { id: bid.id, bidder: toPublic(me), amount: bid.amount, created_at: bid.created_at }, lot: toDetail(lot, me) },
      { status: 201 },
    );
  }),
  http.post(`${API}/lots/:lotId/buyout`, async ({ request, params }) => {
    await delay(300);
    const me = currentUser(request);
    if (!me) return unauthorized();
    const lot = findLot(params.lotId);
    if (!lot || !isPublic(lot)) return notFound("Лот не найден");
    if (lot.buyout_price === null) return error(409, "NO_BUYOUT", "У этого лота нет цены выкупа");
    const failure = placeBid(lot, me, lot.buyout_price);
    if (failure) return failure;
    return HttpResponse.json<S["BuyoutResult"]>({ order_id: lot.order_id!, lot: toDetail(lot, me) }, { status: 201 });
  }),

  // ---- moderation (FR-AUTH-04, FR-ORD-12)
  http.get(`${API}/moderation/lots`, async ({ request }) => {
    await delay(200);
    const auth = requireModerator(request);
    if ("failure" in auth) return auth.failure;
    const queue = db.lots
      .filter((l) => l.status === "PENDING_REVIEW")
      .sort((a, b) => (a.submitted_at ?? 0) - (b.submitted_at ?? 0));
    const url = new URL(request.url);
    return HttpResponse.json<S["ModerationLotPage"]>({
      ...page(queue.map((l) => toModerationLot(l, auth.me)), url, 20),
      total: queue.length,
    });
  }),
  http.post(`${API}/moderation/lots/:lotId/approve`, async ({ request, params }) => {
    await delay(250);
    const auth = requireModerator(request);
    if ("failure" in auth) return auth.failure;
    const lot = findLot(params.lotId);
    if (!lot) return notFound("Лот не найден");
    if (lot.status !== "PENDING_REVIEW") return invalidState("Лот уже проверен");
    const now = Date.now();
    // Старт прошёл, пока лот был на проверке, — сдвигаем на момент одобрения, длительность сохраняется.
    if (lot.starts_at <= now) {
      const duration = lot.ends_at - lot.starts_at;
      lot.starts_at = now;
      lot.ends_at = now + duration;
      lot.status = "ACTIVE";
    } else {
      lot.status = "SCHEDULED";
    }
    notify(lot.artistId, "LOT_APPROVED", "Лот одобрен", `«${lot.title}» прошёл модерацию.`, `/lot/${lot.id}`);
    return HttpResponse.json(toDetail(lot, auth.me));
  }),
  http.post(`${API}/moderation/lots/:lotId/reject`, async ({ request, params }) => {
    await delay(250);
    const auth = requireModerator(request);
    if ("failure" in auth) return auth.failure;
    const lot = findLot(params.lotId);
    if (!lot) return notFound("Лот не найден");
    const { reason } = (await request.json()) as { reason: string };
    if (!reason?.trim()) return validation({ reason: "Укажите причину отказа" });
    if (lot.status !== "PENDING_REVIEW") return invalidState("Лот уже проверен");
    lot.status = "REJECTED";
    lot.rejection_reason = reason.trim();
    notify(lot.artistId, "LOT_REJECTED", "Лот отклонён", `«${lot.title}»: ${lot.rejection_reason}`, "/dashboard/lots");
    return HttpResponse.json(toDetail(lot, auth.me));
  }),
  http.get(`${API}/moderation/disputes`, async ({ request }) => {
    await delay(200);
    const auth = requireModerator(request);
    if ("failure" in auth) return auth.failure;
    const open = db.orders
      .flatMap((o) => o.disputes.filter((d) => d.status === "OPEN").map((d) => ({ o, d })))
      .sort((a, b) => a.d.created_at - b.d.created_at)
      .map<S["DisputeQueueItem"]>(({ o, d }) => ({ ...toDispute(o, d), order: toOrderSummary(o) }));
    return HttpResponse.json<S["DisputePage"]>({ ...page(open, new URL(request.url), 20), total: open.length });
  }),
  http.post(`${API}/moderation/disputes/:disputeId/resolve`, async ({ request, params }) => {
    await delay(300);
    const auth = requireModerator(request);
    if ("failure" in auth) return auth.failure;
    const order = db.orders.find((o) => o.disputes.some((d) => d.id === params.disputeId));
    const dispute = order?.disputes.find((d) => d.id === params.disputeId);
    if (!order || !dispute) return notFound("Спор не найден");
    if (dispute.status !== "OPEN") return invalidState("Спор уже решён");
    const body = (await request.json()) as S["DisputeResolveInput"];
    const fields: Record<string, string> = {};
    if (!body.comment?.trim()) fields.comment = "Объясните решение сторонам";
    const days = body.extend_days ?? 7;
    if (body.decision === "CONTINUE" && (!Number.isInteger(days) || days < 1 || days > 90)) fields.extend_days = "От 1 до 90 дней";
    if (Object.keys(fields).length) return validation(fields);

    const now = Date.now();
    dispute.resolution_comment = body.comment.trim();
    dispute.resolved_at = now;
    if (body.decision === "REFUND") {
      dispute.status = "RESOLVED_REFUND";
      order.transactions.push(transaction("REFUND", order.amount + order.service_fee, now));
      order.cancel_reason_type = "DISPUTE_REFUND";
      setOrderStatus(order, "CANCELLED", auth.me.id, "Спор решён в пользу Клиента, деньги возвращены (REFUND)");
    } else {
      dispute.status = "RESOLVED_CONTINUE";
      dispute.extend_days = days;
      order.work_deadline = Math.max(order.work_deadline ?? now, now) + days * DAY;
      setOrderStatus(order, "IN_PROGRESS", auth.me.id, `Спор решён в пользу Автора, срок продлён на ${days} дн.`);
    }
    const text =
      body.decision === "REFUND"
        ? `Модератор вернул деньги Клиенту по заказу #${order.number}.`
        : `Модератор продлил срок по заказу #${order.number} на ${days} дн.`;
    notify(order.buyerId, "DISPUTE_RESOLVED", "Спор решён", text, orderLink(order));
    notify(order.artistId, "DISPUTE_RESOLVED", "Спор решён", text, orderLink(order));
    return HttpResponse.json(toDispute(order, dispute));
  }),

  // ---- notifications (FR-NOT-01)
  http.get(`${API}/notifications/unread-count`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    return HttpResponse.json({ count: db.notifications.filter((n) => n.userId === me.id && !n.is_read).length });
  }),
  http.get(`${API}/notifications`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get("unread_only") === "true";
    const items = db.notifications
      .filter((n) => n.userId === me.id && (!unreadOnly || !n.is_read))
      .map(({ userId: _userId, ...n }) => n);
    return HttpResponse.json<S["NotificationPage"]>(page(items, url, 20));
  }),
  http.post(`${API}/notifications/read`, async ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    const { ids } = (await request.json()) as { ids: string[] };
    db.notifications.forEach((n) => {
      if (n.userId === me.id && ids.includes(n.id)) n.is_read = true;
    });
    return noContent();
  }),
  http.post(`${API}/notifications/read-all`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    db.notifications.forEach((n) => {
      if (n.userId === me.id) n.is_read = true;
    });
    return noContent();
  }),

  // ---- orders (FR-ORD-*)
  http.get(`${API}/orders`, async ({ request }) => {
    await delay(200);
    const me = currentUser(request);
    if (!me) return unauthorized();
    runOrderTimers();
    const url = new URL(request.url);
    const role = url.searchParams.get("role");
    if (role !== "buyer" && role !== "artist") return validation({ role: "Укажите роль: buyer или artist" });
    const statuses = listParam(url, "status");
    const items = db.orders
      .filter((o) => (role === "buyer" ? o.buyerId : o.artistId) === me.id)
      .filter((o) => !statuses.length || statuses.includes(o.status))
      .sort((a, b) => b.created_at - a.created_at)
      .map(toOrderSummary);
    return HttpResponse.json<S["OrderPage"]>(page(items, url, 20));
  }),
  http.get(`${API}/orders/:orderId`, async ({ request, params }) => {
    await delay(200);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    return respondOrder(r.order, r.role);
  }),
  http.put(`${API}/orders/:orderId/brief`, async ({ request, params }) => {
    await delay(250);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "buyer") return notFound("Заказ не найден");
    if (order.lot.category === "ADOPT") return invalidState("Для адопта бриф не нужен");
    if (order.status !== "AWAITING_PAYMENT") return invalidState("Бриф меняется только до оплаты");
    const body = (await request.json()) as S["BriefInput"];
    const fields: Record<string, string> = {};
    if (!body.text?.trim()) fields.text = "Опишите, что нарисовать";
    else if (body.text.length > 2000) fields.text = "Не больше 2000 символов";
    if (body.reference_file_ids.length > 5) fields.reference_file_ids = "Не больше 5 референсов";
    if (order.lot.category === "YCH" && body.reference_file_ids.length === 0) {
      fields.reference_file_ids = "Для YCH нужен референс персонажа";
    }
    if (Object.keys(fields).length) return validation(fields);
    order.brief = {
      text: body.text.trim(),
      references: body.reference_file_ids.map((id) => db.files.get(id)).filter((f) => f !== undefined),
      deadline_wish: body.deadline_wish?.trim() || null,
    };
    return respondOrder(order, r.role);
  }),
  http.post(`${API}/orders/:orderId/pay`, async ({ request, params }) => {
    await delay(400);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "buyer") return notFound("Заказ не найден");
    if (order.status === "CANCELLED" && order.cancel_reason_type === "UNPAID") {
      return error(409, "PAYMENT_DEADLINE_PASSED", "Срок оплаты истёк — заказ отменён");
    }
    if (order.status !== "AWAITING_PAYMENT") return invalidState("Заказ уже оплачен");
    if (order.lot.category !== "ADOPT" && !order.brief) {
      return error(409, "BRIEF_REQUIRED", "Заполните бриф — без него Автор не начнёт работу");
    }
    // FakeGateway (FR-PAY-01): платёж сразу проходит, как будто ЮKassa прислала payment.succeeded.
    // confirmation_url ведёт обратно на страницу заказа — так же, как return_url после страницы ЮKassa.
    markPaid(order, Date.now());
    emitRealtime(`order:${order.id}`, "order_status_changed", { status: order.status });
    notify(order.artistId, "ORDER_PAID", "Заказ оплачен", `${lotTitle(order)}: Клиент оплатил заказ #${order.number}. Можно начинать работу.`, orderLink(order));
    return HttpResponse.json<S["PayResult"]>({ confirmation_url: `${orderLink(order)}?payment=return` });
  }),
  http.post(`${API}/orders/:orderId/stages/:stageId/submit`, async ({ request, params }) => {
    await delay(300);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "artist") return notFound("Заказ не найден");
    const stage = order.stages.find((s) => s.id === params.stageId);
    if (!stage) return notFound("Этап не найден");
    if (order.status !== "IN_PROGRESS") return invalidState("Пока заказ не в работе, этапы не загружаются");
    if (activeMockStage(order) !== stage || (stage.status !== "PENDING" && stage.status !== "REVISION_REQUESTED")) {
      return invalidState("Этот этап сейчас нельзя загрузить");
    }
    const body = (await request.json()) as S["StageSubmitInput"];
    const file = db.files.get(body.file_id);
    if (!file) return validation({ file_id: "Загрузите файл этапа" });
    if ((body.note?.length ?? 0) > 2000) return validation({ note: "Не больше 2000 символов" });
    stage.status = "SUBMITTED";
    stage.version += 1;
    stage.submitted_at = Date.now();
    stage.file = file;
    stage.note = body.note?.trim() || null;
    order.events.push(orderEvent(order.artistId, `${stage.title} загружен`, Date.now()));
    emitRealtime(`order:${order.id}`, "stage_updated", { stage_id: stage.id });
    notify(
      order.buyerId,
      "STAGE_SUBMITTED",
      "Этап загружен",
      `Автор загрузил «${stage.title}» по заказу #${order.number}. Проверьте и утвердите или запросите правки.`,
      orderLink(order),
    );
    return respondOrder(order, r.role);
  }),
  http.post(`${API}/orders/:orderId/stages/:stageId/approve`, async ({ request, params }) => {
    await delay(300);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "buyer") return notFound("Заказ не найден");
    const stage = order.stages.find((s) => s.id === params.stageId);
    if (!stage) return notFound("Этап не найден");
    if (order.status !== "IN_PROGRESS" || stage.status !== "SUBMITTED") return invalidState("Этап сейчас нельзя утвердить");
    stage.status = "APPROVED";
    order.events.push(orderEvent(order.buyerId, `${stage.title} утверждён`, Date.now()));
    emitRealtime(`order:${order.id}`, "stage_updated", { stage_id: stage.id });
    if (stage.is_final) {
      // FR-ORD-07: утверждение последнего этапа завершает заказ и запускает выплату Автору.
      order.transactions.push(transaction("RELEASE", order.amount, Date.now()));
      setOrderStatus(order, "COMPLETED", order.buyerId, "Заказ завершён, выплата Автору (RELEASE)");
      notify(order.artistId, "ORDER_COMPLETED", "Заказ завершён, выплата отправлена", `Заказ #${order.number} завершён.`, orderLink(order));
    } else {
      notify(order.artistId, "STAGE_APPROVED", "Этап утверждён", `Клиент утвердил «${stage.title}» по заказу #${order.number}.`, orderLink(order));
    }
    return respondOrder(order, r.role);
  }),
  http.post(`${API}/orders/:orderId/stages/:stageId/revisions`, async ({ request, params }) => {
    await delay(300);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "buyer") return notFound("Заказ не найден");
    const stage = order.stages.find((s) => s.id === params.stageId);
    if (!stage) return notFound("Этап не найден");
    if (order.status !== "IN_PROGRESS" || stage.status !== "SUBMITTED" || order.lot.category === "ADOPT") {
      return invalidState("Правки по этому этапу сейчас недоступны");
    }
    if (stage.revisions_used >= stage.revisions_limit) {
      return error(409, "REVISION_LIMIT", "Лимит правок по ToS исчерпан — утвердите этап или откройте спор");
    }
    const body = (await request.json()) as S["RevisionInput"];
    if (!body.comment?.trim()) return validation({ comment: "Опишите, что исправить" });
    if (body.comment.length > 2000) return validation({ comment: "Не больше 2000 символов" });
    stage.status = "REVISION_REQUESTED";
    stage.revisions_used += 1;
    stage.revisions.push({
      id: crypto.randomUUID(),
      comment: body.comment.trim(),
      attachment: body.attachment_file_id ? (db.files.get(body.attachment_file_id) ?? null) : null,
      created_at: new Date().toISOString(),
    });
    order.events.push(orderEvent(order.buyerId, `Запрошены правки: ${stage.title}`, Date.now()));
    emitRealtime(`order:${order.id}`, "stage_updated", { stage_id: stage.id });
    notify(order.artistId, "REVISION_REQUESTED", "Запрошены правки", `Клиент просит исправить «${stage.title}» по заказу #${order.number}.`, orderLink(order));
    return respondOrder(order, r.role);
  }),
  http.post(`${API}/orders/:orderId/cancel`, async ({ request, params }) => {
    await delay(300);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "artist") return notFound("Заказ не найден");
    if (order.status !== "IN_PROGRESS") return invalidState("Отменить можно только заказ в работе");
    const { reason } = (await request.json()) as { reason: string };
    if (!reason?.trim()) return validation({ reason: "Объясните Клиенту причину отмены" });
    order.cancel_reason = reason.trim();
    order.cancel_reason_type = "ARTIST_CANCELLED";
    order.transactions.push(transaction("REFUND", order.amount + order.service_fee, Date.now()));
    setOrderStatus(order, "CANCELLED", order.artistId, "Отменён Автором, деньги возвращены (REFUND)");
    notify(order.buyerId, "ORDER_CANCELLED_BY_ARTIST", "Заказ отменён Автором", `Заказ #${order.number} отменён, деньги возвращаются полностью.`, orderLink(order));
    return respondOrder(order, r.role);
  }),
  http.post(`${API}/orders/:orderId/dispute`, async ({ request, params }) => {
    await delay(300);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "buyer") return notFound("Заказ не найден");
    if (order.disputes.some((d) => d.status === "OPEN")) return error(409, "DISPUTE_ALREADY_OPEN", "Спор по заказу уже открыт");
    const available = disputeAvailableAt(order);
    if (available === null || available > Date.now()) {
      return error(409, "DISPUTE_NOT_AVAILABLE", "Спор пока недоступен", available === null ? {} : { available_at: iso(available) });
    }
    const body = (await request.json()) as S["DisputeInput"];
    if (!body.reason?.trim()) return validation({ reason: "Опишите, что случилось" });
    if (body.reason.length > 2000) return validation({ reason: "Не больше 2000 символов" });
    order.disputes.push({
      id: crypto.randomUUID(),
      status: "OPEN",
      openedById: order.buyerId,
      reason: body.reason.trim(),
      attachments: (body.file_ids ?? []).map((id) => db.files.get(id)).filter((f) => f !== undefined),
      artist_reply: null,
      resolution_comment: null,
      extend_days: null,
      created_at: Date.now(),
      resolved_at: null,
    });
    setOrderStatus(order, "DISPUTE", order.buyerId, "Клиент открыл спор");
    notify(order.artistId, "DISPUTE_OPENED", "Открыт спор", `Клиент открыл спор по заказу #${order.number}. Оставьте объяснение для Модератора.`, orderLink(order));
    notifyModerators("DISPUTE_OPENED", "Открыт спор", `Заказ #${order.number}: решение нужно в течение 48 часов.`, "/moderation?tab=disputes");
    return respondOrder(order, r.role, 201);
  }),
  http.put(`${API}/orders/:orderId/dispute/reply`, async ({ request, params }) => {
    await delay(250);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order } = r;
    if (r.role !== "artist") return notFound("Заказ не найден");
    const open = order.disputes.find((d) => d.status === "OPEN");
    if (!open) return invalidState("Открытого спора нет");
    const { text } = (await request.json()) as { text: string };
    if (!text?.trim()) return validation({ text: "Напишите объяснение" });
    open.artist_reply = text.trim();
    emitRealtime(`order:${order.id}`, "order_status_changed", { status: order.status });
    return respondOrder(order, r.role);
  }),
  http.post(`${API}/orders/:orderId/review`, async ({ request, params }) => {
    await delay(250);
    const r = loadOrder(request, params.orderId);
    if ("failure" in r) return r.failure;
    const { order, me } = r;
    if (r.role !== "buyer") return notFound("Заказ не найден");
    if (order.status !== "COMPLETED") return invalidState("Отзыв можно оставить после завершения заказа");
    if (order.review) return error(409, "REVIEW_EXISTS", "Вы уже оставили отзыв по этому заказу");
    const body = (await request.json()) as S["ReviewInput"];
    if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) return validation({ rating: "Поставьте оценку от 1 до 5" });
    if ((body.comment?.length ?? 0) > 1000) return validation({ comment: "Не больше 1000 символов" });
    const review: S["Review"] = {
      id: crypto.randomUUID(),
      rating: body.rating,
      comment: body.comment?.trim() ?? "",
      author: toPublic(me),
      lot: order.lot,
      created_at: new Date().toISOString(),
    };
    order.review = review;
    (db.reviews[order.artistId] ??= []).unshift(review);
    notify(order.artistId, "REVIEW_RECEIVED", "Новый отзыв", `${lotTitle(order)}: оценка ${review.rating} из 5.`, `/artist/${findUser(order.artistId)!.username}?tab=reviews`);
    return HttpResponse.json(review, { status: 201 });
  }),

  // ---- artists
  http.get(`${API}/artists/:username`, ({ params }) => {
    const user = findUserByUsername(String(params.username));
    if (!user) return notFound("Автор не найден");
    return HttpResponse.json(artistProfile(user));
  }),
  http.get(`${API}/artists/:username/portfolio`, async ({ request, params }) => {
    await delay(200);
    const user = findUserByUsername(String(params.username));
    if (!user) return notFound("Автор не найден");
    return HttpResponse.json<S["PortfolioPage"]>(page(db.portfolio[user.id] ?? [], new URL(request.url), 24));
  }),
  http.get(`${API}/artists/:username/reviews`, ({ request, params }) => {
    const user = findUserByUsername(String(params.username));
    if (!user) return notFound("Автор не найден");
    return HttpResponse.json<S["ReviewPage"]>(page(db.reviews[user.id] ?? [], new URL(request.url), 20));
  }),
  http.get(`${API}/artists/:username/tos`, ({ params }) => {
    const user = findUserByUsername(String(params.username));
    if (!user) return notFound("Автор не найден");
    const tos = currentTos(user.id);
    return tos ? HttpResponse.json(tos) : error(404, "TOS_NOT_SET", "Автор ещё не заполнил условия");
  }),
];
