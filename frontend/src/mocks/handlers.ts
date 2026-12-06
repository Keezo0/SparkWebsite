// Обработчики MSW по контракту openapi.yaml. Покрывают то, что нужно экранам текущего этапа;
// новые эндпоинты добавляются вместе с экранами (Ф2–Ф6).
import { http, HttpResponse, delay } from "msw";
import type { components } from "@/shared/api/schema";
import { MOCK_PASSWORD, mockArtist, mockLots, mockNotifications, mockOrders, mockUsers } from "./data";

type S = components["schemas"];
const API = "*/api/v1";

// ---- состояние мок-сессии: переживает перезагрузку страницы в браузере
const SESSION_KEY = "spark.mock.session";
let memorySession: keyof typeof mockUsers | null = null;

function getSession(): keyof typeof mockUsers | null {
  try {
    const v = localStorage.getItem(SESSION_KEY);
    return v === "client" || v === "moderator" ? v : null;
  } catch {
    return memorySession;
  }
}
function setSession(v: keyof typeof mockUsers | null) {
  memorySession = v;
  try {
    if (v) localStorage.setItem(SESSION_KEY, v);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* node */
  }
}
export function resetMockSession(v: keyof typeof mockUsers | null = null) {
  setSession(v);
}

const error = (status: number, code: S["ErrorCode"], message: string, details: Record<string, unknown> = {}): Response =>
  HttpResponse.json<S["Error"]>({ code, message, details }, { status });

function authResponse(role: keyof typeof mockUsers): S["AuthResponse"] {
  return { access_token: `mock-token-${role}`, expires_in: 900, user: mockUsers[role] };
}

function currentUser(request: Request) {
  const auth = request.headers.get("Authorization");
  const role = auth?.replace("Bearer mock-token-", "");
  return role === "client" || role === "moderator" ? mockUsers[role] : null;
}

const unauthorized = (): Response => error(401, "UNAUTHORIZED", "Войдите, чтобы продолжить");

let notifications = mockNotifications();

export const handlers = [
  http.get(`${API}/healthz`, () => HttpResponse.json({ status: "ok" as const })),

  // ---- auth
  http.post(`${API}/auth/login`, async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as S["LoginRequest"];
    const role = (Object.keys(mockUsers) as (keyof typeof mockUsers)[]).find((r) => mockUsers[r].email === body.email);
    if (!role || body.password !== MOCK_PASSWORD) {
      return error(401, "INVALID_CREDENTIALS", "Неверный email или пароль");
    }
    setSession(role);
    return HttpResponse.json(authResponse(role));
  }),
  http.post(`${API}/auth/register`, async ({ request }) => {
    const body = (await request.json()) as S["RegisterRequest"];
    if (body.username === mockUsers.client.username) {
      return error(409, "USERNAME_TAKEN", "Этот username уже занят");
    }
    setSession("client");
    return HttpResponse.json(authResponse("client"), { status: 201 });
  }),
  http.post(`${API}/auth/refresh`, () => {
    const role = getSession();
    return role ? HttpResponse.json(authResponse(role)) : unauthorized();
  }),
  http.post(`${API}/auth/logout`, () => {
    setSession(null);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${API}/auth/verify-email`, () => new HttpResponse(null, { status: 204 })),

  // ---- me
  http.get(`${API}/me`, ({ request }) => {
    const me = currentUser(request);
    return me ? HttpResponse.json(me) : unauthorized();
  }),

  // ---- lots
  http.get(`${API}/lots`, async ({ request }) => {
    await delay(250);
    const url = new URL(request.url);
    const category = url.searchParams.get("category");
    const q = url.searchParams.get("q")?.toLowerCase();
    const sort = (url.searchParams.get("sort") ?? "ending_soon") as S["LotSort"];
    const limit = Number(url.searchParams.get("limit") ?? 24);
    const offset = Number(url.searchParams.get("cursor") ?? 0);

    let items = mockLots();
    if (category) items = items.filter((l) => l.category === category);
    if (q) items = items.filter((l) => l.title.toLowerCase().includes(q) || l.artist.username.includes(q));
    const price = (l: S["LotCard"]) => l.current_bid ?? l.starting_bid;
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

    const page = items.slice(offset, offset + limit);
    return HttpResponse.json<S["LotPage"]>({
      items: page,
      total: items.length,
      next_cursor: offset + limit < items.length ? String(offset + limit) : null,
      server_time: new Date().toISOString(),
    });
  }),

  // ---- notifications
  http.get(`${API}/notifications/unread-count`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    return HttpResponse.json({ count: notifications.filter((n) => !n.is_read).length });
  }),
  http.get(`${API}/notifications`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    const unreadOnly = new URL(request.url).searchParams.get("unread_only") === "true";
    const items = unreadOnly ? notifications.filter((n) => !n.is_read) : notifications;
    return HttpResponse.json<S["NotificationPage"]>({ items, next_cursor: null });
  }),
  http.post(`${API}/notifications/read-all`, ({ request }) => {
    if (!currentUser(request)) return unauthorized();
    notifications = notifications.map((n) => ({ ...n, is_read: true }));
    return new HttpResponse(null, { status: 204 });
  }),

  // ---- orders
  http.get(`${API}/orders`, ({ request }) => {
    const me = currentUser(request);
    if (!me) return unauthorized();
    const role = new URL(request.url).searchParams.get("role");
    const items = role === "buyer" ? mockOrders(me) : [];
    return HttpResponse.json<S["OrderPage"]>({ items, next_cursor: null });
  }),

  // ---- artists
  http.get(`${API}/artists/:username`, ({ params }) => {
    if (params.username !== mockArtist.username) return error(404, "NOT_FOUND", "Автор не найден");
    return HttpResponse.json<S["ArtistProfile"]>({
      ...mockArtist,
      bio: "О себе: короткое описание автора.",
      banner_url: null,
      availability: "OPEN",
      rating: 4.8,
      reviews_count: 12,
      completed_orders_count: 15,
      unpaid_count: 0,
    });
  }),
];
