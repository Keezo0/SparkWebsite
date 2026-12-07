import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/** Заголовок страницы — Heebo 700, 34/42 (на мобильном 28/34). Young Serif — только логотип. */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cn("text-display-md font-bold text-text sm:text-display-lg", className)}>{children}</h1>;
}
