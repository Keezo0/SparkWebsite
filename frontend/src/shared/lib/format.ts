// Форматирование для интерфейса: локаль ru-RU, валюта ₽, даты «27.11 14:00» (AGENTS.md, «Интерфейс»).
// Суммы приходят из API в копейках (openapi.yaml#/components/schemas/Money).

/** Неразрывный пробел: между числом и «₽», «дн». */
export const NBSP = String.fromCharCode(160);

const rubFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

/** 126000 → «1 260 ₽»; копейки показываются, только если они есть (1 260,50 ₽). */
export function formatRub(kopecks: number): string {
  return `${rubFormatter.format(kopecks / 100)}${NBSP}₽`;
}

/** Рубли из поля ввода → копейки. Возвращает null, если строка не число. */
export function rublesToKopecks(input: string): number | null {
  // \s в JS включает и неразрывные пробелы, которые вставляет Intl.NumberFormat.
  const normalized = input.replace(/[\s₽]/g, "").replace(",", ".");
  if (normalized === "" || !/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** «27.11 14:00» — в часовом поясе пользователя. */
export function formatDateTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** История ставок: «сегодня 14:02», «вчера 22:15», раньше — «25.11 09:30». */
export function formatRelativeDateTime(iso: string | Date, now: Date = new Date()): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days === 0) return `сегодня ${time}`;
  if (days === 1) return `вчера ${time}`;
  return formatDateTime(d);
}

/** Рейтинг 4.833 → «4,8». */
export function formatRating(rating: number): string {
  return rating.toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** «27.11.2026». */
export function formatDate(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Оставшееся время: «02:14:05», больше суток — «3 дн 02:14:05». Отрицательное → «00:00:00». */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const hms = `${pad(h)}:${pad(m)}:${pad(s)}`;
  return days > 0 ? `${days}${NBSP}дн ${hms}` : hms;
}

/**
 * Крупная длительность для сроков: «6 дн 23 ч», «22 ч», «41 мин». Меньше минуты — «меньше минуты».
 * Отрицательное → «0 мин». Для таймеров торгов — formatCountdown.
 */
export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const minutes = totalMin % 60;
  if (days > 0) return hours > 0 ? `${days}${NBSP}дн ${hours}${NBSP}ч` : `${days}${NBSP}дн`;
  if (hours > 0) return `${hours}${NBSP}ч`;
  if (ms > 0 && totalMin === 0) return "меньше минуты";
  return `${minutes}${NBSP}мин`;
}

/**
 * Сколько прошло: «только что», «5 мин назад», «3 ч назад», «вчера», «2 дня назад»; старше недели — «25.11».
 * Время уведомлений и очереди модерации (экраны 14, 15).
 */
export function formatTimeAgo(iso: string | Date, now: Date | number = Date.now()): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const nowMs = typeof now === "number" ? now : now.getTime();
  const diffMin = Math.floor((nowMs - d.getTime()) / 60_000);
  if (diffMin < 1) return "только что";
  if (diffMin < 60) return `${diffMin}${NBSP}мин назад`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `${hours}${NBSP}ч назад`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "вчера";
  if (days < 7) return `${days}${NBSP}${plural(days, ["день", "дня", "дней"])} назад`;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

/** Склонение: plural(5, ["лот", "лота", "лотов"]) → «лотов». */
export function plural(n: number, forms: readonly [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}
