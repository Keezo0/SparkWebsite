// Обработчики MSW по контракту openapi.yaml. Ведут себя как сервер: проверяют права и бизнес-правила
// (FR-AUC-01…04, FR-PROF-05, FR-AUTH-06) и меняют базу моков из data.ts.
// Новые эндпоинты добавляются вместе с экранами (Ф4–Ф6).
import { http, HttpResponse, delay, ws } from "msw";
import type { components } from "@/shared/api/schema";
import {
  MOCK_PASSWORD,
  currentTos,
  db,
  effectiveStatus,
  findUser,
  findUserByUsername,
  mockOrders,
  resetMockDb,
  toPublic,
  type MockLot,
  type MockRole,
} from "./data";

type S = components["schemas"];
type Me = S["Me"];
const API = "*/api/v1";
const isTest = import.meta.env.MODE === "test";

// Правила аукциона — те же значения, что в конфигурации сервера (FR-AUC-02, FR-PAY-06).
const ANTI_SNIPE_WINDOW_MS = 3 * 60_000;
const ANTI_SNIPE_EXTEND_MS = 5 * 60_000;
const ANTI_SNIPE_MAX = 3;
const SERVICE_FEE_PERCENT = 5;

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
const notFound = (message = "Не найдено"): Response => error(404, "NOT_FOUND", message);

const tokenFor = (user: Me) => `mock-token-${user.id}`;
const userFromToken = (token: string | null | undefined) => findUser(token?.replace(/^(Bearer )?mock-token-/, ""));

function authResponse(user: Me): S["AuthResponse"] {
  return { access_token: tokenFor(user), expires_in: 900, user };
}
const currentUser = (request: Request) => userFromToken(request.headers.get("Authorization"));

const iso = (ms: number) => new Date(ms).toISOString();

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

function toDetail(lot: MockLot, viewer: Me | null): S["LotDetail"] {
  const now = Date.now();
  const card = toCard(lot, now);
  const last = lot.bids.at(-1);
  const tos = currentTos(lot.artistId);
  const isMine = viewer?.id === lot.artistId;
  const finished = card.status === "FINISHED" || card.status === "BOUGHT_OUT";
  // Заказ создаётся при завершении с победителем (FR-ORD-01); в моках — при первом чтении.
  if (finished && last && !lot.order_id) lot.order_id = `66666666-6666-4666-8666-${lot.id.slice(-12)}`;
  const isWinner = Boolean(viewer && finished && last?.bidderId === viewer.id);
  return {
    ...card,
    description: lot.description,
    previews: lot.previews,
    tags: lot.tags,
    min_step: lot.min_step,
    min_next_bid: minNextBid(lot),
    leader: last ? toPublic(findUser(last.bidderId)!) : null,
    extensions_count: lot.extensions_count,
    service_fee_percent: SERVICE_FEE_PERCENT,
    tos,
    my_tos_accepted: Boolean(viewer && tos && db.tosAcceptances.has(tosKey(viewer.id, lot.id, tos.id))),
    is_mine: isMine,
    submitted_at: null,
    rejection_reason: null,
    order_id: isMine || isWinner ? lot.order_id : null,
    server_time: new Date(now).toISOString(),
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
    lot.order_id = crypto.randomUUID();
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
function startSimulation(room: string) {
  if (isTest || simulations.has(room) || !room.startsWith("lot:")) return;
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
      // Гость может подписаться только на lot:{id}; order:{id} — только участникам (здесь упрощено).
      if (msg.action === "subscribe" && (msg.room.startsWith("lot:") || user)) join(msg.room);
      if (msg.action === "unsubscribe") leave(msg.room);
    } catch {
      /* мусор игнорируем, как и сервер */
    }
  });
  client.addEventListener("close", () => [...joined].forEach(leave));
});

// ---------------------------------------------------------------- файлы

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MB = 1024 * 1024;
const fileLimits: Partial<Record<S["FilePurpose"], { types: string[]; max: number }>> = {
  AVATAR: { types: IMAGE_TYPES, max: 20 * MB },
  BANNER: { types: IMAGE_TYPES, max: 20 * MB },
  PORTFOLIO: { types: IMAGE_TYPES, max: 20 * MB },
  LOT_PREVIEW: { types: IMAGE_TYPES, max: 20 * MB },
};

function objectUrl(file: File, id: string): string {
  try {
    if (typeof URL.createObjectURL === "function") return URL.createObjectURL(file);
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
    completed_orders_count: reviews.length + 3,
    unpaid_count: user.unpaid_count,
  };
}

function page<T>(items: T[], url: URL, defaultLimit: number) {
  const limit = Number(url.searchParams.get("limit") ?? defaultLimit);
  const offset = Number(url.searchParams.get("cursor") ?? 0);
  return {
    items: items.slice(offset, offset + limit),
    next_cursor: offset + limit < items.length ? String(offset + limit) : null,
  };
}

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
    return new HttpResponse(null, { status: 204 });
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
    return new HttpResponse(null, { status: 204 });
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

  // ---- files
  http.post(`${API}/files`, async ({ request }) => {
    await delay(300);
    if (!currentUser(request)) return unauthorized();
    const form = await request.formData();
    const file = form.get("file");
    const purpose = form.get("purpose") as S["FilePurpose"] | null;
    if (!(file instanceof File) || !purpose) return validation({ file: "Выберите файл" });
    const limits = fileLimits[purpose];
    if (limits && !limits.types.includes(file.type)) {
      return error(400, "FILE_TYPE_NOT_ALLOWED", "Подходят только изображения JPG, PNG или WebP");
    }
    if (limits && file.size > limits.max) {
      return error(400, "FILE_TOO_LARGE", `Файл больше ${Math.round(limits.max / MB)} МБ`);
    }
    const id = crypto.randomUUID();
    const ref: S["FileRef"] = {
      id,
      url: objectUrl(file, id),
      url_expires_at: null,
      content_type: file.type,
      size: file.size,
      visibility: "PUBLIC",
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
  http.get(`${API}/lots/:lotId`, async ({ request, params }) => {
    await delay(200);
    const lot = findLot(params.lotId);
    const me = currentUser(request);
    if (!lot || (!isPublic(lot) && me?.id !== lot.artistId && !me?.is_moderator)) return notFound("Лот не найден");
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
    return new HttpResponse(null, { status: 204 });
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

  // ---- notifications
  http.get(`${API}/notifications/unread-count`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    return HttpResponse.json({ count: db.notifications.filter((n) => !n.is_read).length });
  }),
  http.get(`${API}/notifications`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    const unreadOnly = new URL(request.url).searchParams.get("unread_only") === "true";
    const items = unreadOnly ? db.notifications.filter((n) => !n.is_read) : db.notifications;
    return HttpResponse.json<S["NotificationPage"]>({ items, next_cursor: null });
  }),
  http.post(`${API}/notifications/read-all`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    db.notifications = db.notifications.map((n) => ({ ...n, is_read: true }));
    return new HttpResponse(null, { status: 204 });
  }),

  // ---- orders
  http.get(`${API}/orders`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    const role = new URL(request.url).searchParams.get("role");
    const author = findUser(db.roles.author)!;
    const items = role === "buyer" ? mockOrders(toPublic(me), toPublic(author)) : [];
    return HttpResponse.json<S["OrderPage"]>({ items, next_cursor: null });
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
