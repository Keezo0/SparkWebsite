// Access-токен живёт только в памяти вкладки (не в localStorage — XSS не украдёт его надолго).
// Refresh-токен — httpOnly-cookie, JS его не видит (FR-AUTH-02).
let accessToken: string | null = null;
const listeners = new Set<() => void>();

export const tokenStore = {
  get: () => accessToken,
  set(token: string | null) {
    accessToken = token;
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Значение cookie csrf_token для заголовка X-CSRF-Token (double submit, NFR-02). */
export function readCsrfCookie(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}
