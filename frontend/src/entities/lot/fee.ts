// Сервисный сбор (FR-PAY-06): победитель платит ставку плюс сбор, Автор получает ставку без удержаний.
// Окончательную сумму считает сервер при создании сделки; здесь — подсказка в панели ставок.

/** Сбор в копейках: процент от суммы, округление до копейки. */
export function serviceFee(amountKopecks: number, percent: number): number {
  return Math.round((amountKopecks * percent) / 100);
}

/** Сколько заплатит победитель: ставка + сбор. */
export function totalWithFee(amountKopecks: number, percent: number): number {
  return amountKopecks + serviceFee(amountKopecks, percent);
}

/** «5%», «2,5%». */
export function formatPercent(percent: number): string {
  return `${percent.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}%`;
}
