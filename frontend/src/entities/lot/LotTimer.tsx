import type { LotCard } from "@/shared/api/types";
import { cn } from "@/shared/lib/cn";
import { formatCountdown } from "@/shared/lib/format";
import { ENDING_SOON_MS, useCountdown } from "@/shared/lib/serverClock";

/**
 * Таймер лота от серверного ends_at (FR-AUC-07): «Осталось чч:мм:сс», цветом primary,
 * меньше 3 минут — danger. Для SCHEDULED — время до старта.
 */
export function LotTimer({ lot, className }: { lot: Pick<LotCard, "status" | "starts_at" | "ends_at">; className?: string }) {
  const scheduled = lot.status === "SCHEDULED";
  const left = useCountdown(scheduled ? lot.starts_at : lot.ends_at);

  if (lot.status === "BOUGHT_OUT") return <span className={cn("text-text-muted", className)}>Выкуплен</span>;
  if (lot.status !== "ACTIVE" && !scheduled) return <span className={cn("text-text-muted", className)}>Торги завершены</span>;
  if (left === null) return null;

  const endingSoon = !scheduled && left < ENDING_SOON_MS;
  return (
    <span className={cn("tabular", endingSoon ? "text-danger" : "text-primary", className)}>
      {scheduled ? "Старт через " : "Осталось "}
      <time dateTime={scheduled ? lot.starts_at : lot.ends_at}>{formatCountdown(left)}</time>
    </span>
  );
}
