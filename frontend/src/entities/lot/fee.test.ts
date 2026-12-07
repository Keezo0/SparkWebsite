import { afterWinSteps } from "./afterWin";
import { formatPercent, serviceFee, totalWithFee } from "./fee";

describe("сервисный сбор (FR-PAY-06)", () => {
  it("5% от ставки в копейках", () => {
    expect(serviceFee(130000, 5)).toBe(6500);
    expect(totalWithFee(130000, 5)).toBe(136500);
  });
  it("округляет до копейки", () => {
    expect(serviceFee(12345, 5)).toBe(617); // 617,25
    expect(serviceFee(12350, 5)).toBe(618); // 617,5 → 618
  });
  it("формат процента", () => {
    expect(formatPercent(5)).toBe("5%");
    expect(formatPercent(2.5)).toBe("2,5%");
  });
});

describe("что будет после победы (FR-LOT-04)", () => {
  const tos = { revisions_per_stage: 2, turnaround_days: 21 };
  it("YCH: бриф обязателен, этапы Скетч → Финал", () => {
    const steps = afterWinSteps("YCH", tos);
    expect(steps.join(" ")).toMatch(/обязателен/);
    expect(steps.join(" ")).toMatch(/Скетч → Финал, правки по ToS — 2 на этап\. Срок — до 21 дня/);
  });
  it("Коммишен: три этапа", () => expect(afterWinSteps("COMMISSION", tos).join(" ")).toMatch(/Скетч → Цвет → Финал/));
  it("Адопт: передача без правок", () => {
    const text = afterWinSteps("ADOPT", tos).join(" ");
    expect(text).toMatch(/«Передача»/);
    expect(text).toMatch(/Правки для адопта не предусмотрены/);
  });
  it("без ToS — общие формулировки", () => expect(afterWinSteps("YCH", null).join(" ")).toMatch(/по условиям Автора/));
  it("первый шаг — оплата за 24 часа", () => expect(afterWinSteps("ADOPT", null)[0]).toMatch(/24 часов/));
});
