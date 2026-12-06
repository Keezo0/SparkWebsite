import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { SparkIcon } from "./icons";

interface StateProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** Пустое состояние: что здесь появится и что сделать («Ставок пока нет — сделайте первую»). */
export function EmptyState({ title, description, action, className }: StateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-10 text-center", className)}>
      <SparkIcon size={24} className="text-accent" />
      <p className="text-lg font-semibold text-text">{title}</p>
      {description && <p className="max-w-md text-base text-text-muted">{description}</p>}
      {action}
    </div>
  );
}

/** Ошибка: что случилось и что сделать, без извинений (DESIGN.md). */
export function ErrorState({ title, description, action, className }: StateProps) {
  return (
    <div
      role="alert"
      className={cn("flex flex-col items-center gap-3 rounded-card border border-warning-border bg-warning-bg px-6 py-10 text-center", className)}
    >
      <p className="text-lg font-semibold text-text">{title}</p>
      {description && <p className="max-w-md text-base text-text-muted">{description}</p>}
      {action}
    </div>
  );
}
