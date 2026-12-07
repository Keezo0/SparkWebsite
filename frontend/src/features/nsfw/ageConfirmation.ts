// Подтверждение возраста 18+ для NSFW (FR-PROF-03): спрашиваем один раз, выбор запоминается на клиенте.
// Общий стор, чтобы все размытые работы на странице узнали о подтверждении одновременно.
import { useSyncExternalStore } from "react";

const KEY = "spark.nsfw.ageConfirmed";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

let confirmed = read();

export function confirmAge(): void {
  confirmed = true;
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* приватный режим: подтверждение живёт до перезагрузки */
  }
  listeners.forEach((l) => l());
}

/** Для тестов: забыть подтверждение. */
export function resetAgeConfirmation(): void {
  confirmed = false;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAgeConfirmed(): boolean {
  return useSyncExternalStore(subscribe, () => confirmed, () => false);
}
