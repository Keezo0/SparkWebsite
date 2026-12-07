import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

interface NoticeProps {
  /** warning — фон и обводка warning (предупреждения, «заполните ToS»); info — surface-muted. */
  tone?: "warning" | "info";
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** status — вежливое объявление скринридеру; alert — срочное (ошибка действия). */
  role?: "status" | "alert";
}

/** Плашка-предупреждение в потоке страницы: что случилось и что сделать. */
export function Notice({ tone = "warning", title, children, action, className, role }: NoticeProps) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-col gap-3 rounded-card border p-4 text-base text-text sm:flex-row sm:items-center sm:justify-between",
        tone === "warning" ? "border-warning-border bg-warning-bg" : "border-border bg-surface-muted",
        className,
      )}
    >
      <div className="flex flex-col gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
