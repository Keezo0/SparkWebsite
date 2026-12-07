import type { LotCard as LotCardData } from "@/shared/api/types";
import { cn } from "@/shared/lib/cn";
import { LotCard, LotCardSkeleton } from "./LotCard";

/**
 * Сетка карточек лотов (каталог, лоты Автора). Колонки от 240 px с зазором 24: на десктопе с панелью
 * фильтров помещаются 4 карточки, как на макете 01, на 360 px — одна.
 */
const grid = "grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6";

export function LotGrid({ lots, className }: { lots: LotCardData[]; className?: string }) {
  return (
    <ul className={cn(grid, className)}>
      {lots.map((lot) => (
        <li key={lot.id}>
          <LotCard lot={lot} />
        </li>
      ))}
    </ul>
  );
}

export function LotGridSkeleton({ count = 8, label = "Загрузка лотов" }: { count?: number; label?: string }) {
  return (
    <div className={grid} aria-busy="true" aria-label={label} role="status">
      {Array.from({ length: count }, (_, i) => (
        <LotCardSkeleton key={i} />
      ))}
    </div>
  );
}
