import { cn } from "@/shared/lib/cn";

/** Заглушка на время загрузки. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-input bg-surface-muted", className)} />;
}
