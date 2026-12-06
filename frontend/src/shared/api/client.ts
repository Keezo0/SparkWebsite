// Типизированный клиент API: пути и тела берутся из schema.d.ts (openapi.yaml).
import createClient, { type Middleware } from "openapi-fetch";
import { ApiError } from "./errors";
import type { paths } from "./schema";
import type { AuthResponse } from "./types";
import { readCsrfCookie, tokenStore } from "./tokenStore";

const API_PREFIX = "/api/v1";

function baseUrl(): string {
  // Абсолютный адрес нужен fetch в Node (тесты); в браузере совпадает с текущим origin.
  return `${window.location.origin}${API_PREFIX}`;
}

let refreshing: Promise<AuthResponse | null> | null = null;

/**
 * Обновляет access-токен по refresh-cookie. Одновременные вызовы склеиваются в один запрос.
 * Возвращает null, если сессии нет.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${baseUrl()}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRF-Token": readCsrfCookie() },
      });
      if (!res.ok) {
        tokenStore.set(null);
        return null;
      }
      const body = (await res.json()) as AuthResponse;
      tokenStore.set(body.access_token);
      return body;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

const retryCopies = new WeakMap<Request, Request>();

const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = tokenStore.get();
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    if (!request.url.includes("/auth/")) retryCopies.set(request, request.clone());
    return request;
  },
  async onResponse({ request, response }) {
    // Access-токен истёк — один раз обновляем и повторяем запрос.
    const copy = retryCopies.get(request);
    if (response.status !== 401 || !copy || !tokenStore.get()) return response;
    const session = await refreshSession();
    if (!session) return response;
    copy.headers.set("Authorization", `Bearer ${session.access_token}`);
    return fetch(copy);
  },
};

export const api = createClient<paths>({
  baseUrl: typeof window === "undefined" ? API_PREFIX : baseUrl(),
  credentials: "include",
  // fetch берётся в момент запроса, а не при создании клиента — так его подменяют MSW и тесты.
  fetch: (request) => globalThis.fetch(request),
});
api.use(authMiddleware);

/**
 * Разворачивает ответ openapi-fetch: возвращает data или бросает ApiError.
 * Пример: const lot = await unwrap(api.GET("/lots/{lotId}", { params: { path: { lotId } } }));
 */
export async function unwrap<T>(
  promise: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: Awaited<typeof promise>;
  try {
    result = await promise;
  } catch {
    throw new ApiError(0, undefined);
  }
  const { data, error, response } = result;
  if (!response.ok) throw new ApiError(response.status, error as ConstructorParameters<typeof ApiError>[1]);
  return data as T;
}
