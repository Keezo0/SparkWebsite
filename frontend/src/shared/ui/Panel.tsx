import type { HTMLAttributes } from "react";
import { cn } from "@/shared/lib/cn";

/** Панель (бриф, этап, форма): белая, обводка border, радиус 20, отступ 24. */
export function Panel({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-panel border border-border bg-surface p-6", className)} {...rest} />;
}

/** Карточка (строка очереди, уведомление): радиус 16, без тени. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card border border-border bg-surface", className)} {...rest} />;
}
