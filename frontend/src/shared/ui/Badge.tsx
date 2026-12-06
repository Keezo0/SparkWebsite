import type { ReactNode } from "react";
import type { LotCategory } from "@/shared/api/types";
import { CATEGORY_LABEL } from "@/shared/config/labels";
import { cn } from "@/shared/lib/cn";

const pill = "inline-flex h-5.5 items-center rounded-badge px-2.5 text-caption font-medium whitespace-nowrap";

const categoryClass: Record<LotCategory, string> = {
  ADOPT: "bg-cat-adopt-bg text-cat-adopt-text",
  YCH: "bg-cat-ych-bg text-cat-ych-text",
  COMMISSION: "bg-cat-commission-bg text-cat-commission-text border border-cat-commission-border",
};

/** Бейдж категории лота (FR-CAT-05). Цвета категорий не используются для статусов. */
export function CategoryBadge({ category, className }: { category: LotCategory; className?: string }) {
  return <span className={cn(pill, categoryClass[category], className)}>{CATEGORY_LABEL[category]}</span>;
}

/** Статусный бейдж (В работе, Ждёт оплаты, Спор открыт, SFW/NSFW) — фон surface-muted. */
export function StatusBadge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn(pill, "bg-surface-muted text-text", className)}>{children}</span>;
}
