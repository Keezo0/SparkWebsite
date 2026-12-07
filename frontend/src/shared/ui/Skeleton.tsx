import type { CSSProperties } from "react";
import { cn } from "@/shared/lib/cn";

/** Заглушка на время загрузки. style — для заданной высоты (плитки портфолио разной высоты). */
export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-input bg-surface-muted", className)} style={style} />;
}
