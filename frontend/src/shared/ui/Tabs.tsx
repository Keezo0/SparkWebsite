import * as TabsPrimitive from "@radix-ui/react-tabs";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Content;

export interface TabItem {
  value: string;
  label: ReactNode;
}

/** Вкладки: текст 14, активная — 600 и полоса 3 px accent снизу, общая линия-разделитель. */
export function TabsList({ items, className, "aria-label": ariaLabel }: { items: TabItem[]; className?: string; "aria-label"?: string }) {
  return (
    <TabsPrimitive.List
      aria-label={ariaLabel}
      className={cn("flex gap-1 overflow-x-auto border-b border-border", className)}
    >
      {items.map((item) => (
        <TabsPrimitive.Trigger
          key={item.value}
          value={item.value}
          className={cn(
            "relative -mb-px shrink-0 px-3 pb-3 pt-1 text-base text-text-muted transition-colors hover:text-text",
            "data-[state=active]:font-semibold data-[state=active]:text-text",
            "after:absolute after:inset-x-0 after:bottom-0 after:h-0.75 after:rounded-full after:bg-transparent",
            "data-[state=active]:after:bg-accent",
          )}
        >
          {item.label}
        </TabsPrimitive.Trigger>
      ))}
    </TabsPrimitive.List>
  );
}
