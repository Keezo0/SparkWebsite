// Серверные часы (FR-AUC-07): таймеры считаются от серверного ends_at с поправкой на
// разницу между server_time из ответа API и часами браузера.
import { useSyncExternalStore } from "react";

let offsetMs = 0;

/** Вызывать при каждом ответе, где есть server_time. */
export function syncServerTime(serverTimeIso: string, receivedAt: number = Date.now()): void {
  const server = Date.parse(serverTimeIso);
  if (!Number.isNaN(server)) offsetMs = server - receivedAt;
}

/** Текущее серверное время в мс. */
export function serverNow(): number {
  return Date.now() + offsetMs;
}

// Один общий секундный тик на все таймеры страницы (а не по интервалу на карточку).
const listeners = new Set<() => void>();
let intervalId: number | undefined;
let nowSecond = Math.floor(serverNow() / 1000);

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (intervalId === undefined) {
    // Пока подписчиков не было, тик стоял — без этого первая секунда таймера показала бы время
    // из прошлого (например, минутной давности), а проверки «время вышло» сработали бы неверно.
    nowSecond = Math.floor(serverNow() / 1000);
    intervalId = window.setInterval(() => {
      nowSecond = Math.floor(serverNow() / 1000);
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && intervalId !== undefined) {
      window.clearInterval(intervalId);
      intervalId = undefined;
    }
  };
}

function getSnapshot() {
  return nowSecond;
}

/** Серверное время с точностью до секунды; компонент перерисовывается раз в секунду. */
export function useServerNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot) * 1000;
}

/** Миллисекунды до момента `targetIso` по серверным часам; null — дата не задана. */
export function useCountdown(targetIso: string | null | undefined): number | null {
  const now = useServerNow();
  const target = targetIso ? Date.parse(targetIso) : NaN;
  return Number.isNaN(target) ? null : target - now;
}

/** Порог «скоро конец» — таймер краснеет (FR-AUC-07, DESIGN.md). */
export const ENDING_SOON_MS = 3 * 60 * 1000;
