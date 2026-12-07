import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: SegmentOption<T>[];
  /** Видимая подпись группы (метка 12/500, как у поля). */
  label?: ReactNode;
  "aria-label"?: string;
  className?: string;
}

/**
 * Выбор одного из нескольких вариантов пилюлями: «Все / SFW / NSFW», «Открыт / Лист ожидания / Закрыт».
 * По смыслу — радиогруппа: стрелки переключают вариант, Tab уходит из группы.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  label,
  "aria-label": ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label && <span className="text-caption font-medium text-text">{label}</span>}
      <RadioGroupPrimitive.Root
        value={value}
        onValueChange={(v) => onValueChange(v as T)}
        aria-label={ariaLabel ?? (typeof label === "string" ? label : undefined)}
        orientation="horizontal"
        className="flex flex-wrap gap-2"
      >
        {options.map((o) => (
          <RadioGroupPrimitive.Item
            key={o.value}
            value={o.value}
            className={cn(
              "inline-flex h-7 items-center rounded-badge border px-3 text-caption text-text transition-colors",
              "border-transparent bg-surface-muted hover:border-border-strong",
              "data-[state=checked]:border-accent data-[state=checked]:bg-surface data-[state=checked]:font-semibold",
            )}
          >
            {o.label}
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
    </div>
  );
}
