// Ручки моков для сквозных тестов Playwright и демо в браузере (только режим разработки на моках).
// Сервер в этих местах опирается на часы и тикер (FR-AUC-05) — здесь время «перематывается» вызовом.
import { mockFinishAuction, setMockSimulations } from "./handlers";

export interface SparkMockDevtools {
  /** Завершить торги сейчас: победитель — лидер, создаётся заказ. Возвращает id заказа. */
  finishAuction: (lotId: string) => string | null;
  /** Включить или выключить «Миру», которая перебивает ставки на открытой странице лота. */
  setSimulations: (enabled: boolean) => void;
}

declare global {
  interface Window {
    __sparkMocks?: SparkMockDevtools;
  }
}

export function installMockDevtools() {
  window.__sparkMocks = { finishAuction: mockFinishAuction, setSimulations: setMockSimulations };
}
