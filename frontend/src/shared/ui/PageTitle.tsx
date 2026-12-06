import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/** Заголовок страницы — Young Serif 34/42 (на мобильном 28/34). */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cn("font-display text-display-md text-text sm:text-display-lg", className)}>{children}</h1>;
}
