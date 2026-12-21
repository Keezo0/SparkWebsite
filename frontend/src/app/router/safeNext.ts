import { routes } from "@/shared/config/routes";

/**
 * Адрес из ?next= — только внутренний путь (защита от открытого редиректа). Проверка префиксов «/» и «//»
 * недостаточна: браузер читает «/\evil.com» и «/\t/evil.com» как «//evil.com». Поэтому разбираем адрес
 * так же, как браузер, и сверяем origin.
 */
export function safeNext(next: string | null): string {
  if (!next?.startsWith("/")) return routes.catalog();
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin) return routes.catalog();
    return url.pathname + url.search + url.hash;
  } catch {
    return routes.catalog();
  }
}
