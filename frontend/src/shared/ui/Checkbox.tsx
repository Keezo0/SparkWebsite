import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { useId, type ReactNode, type Ref } from "react";
import { cn } from "@/shared/lib/cn";
import { CheckIcon } from "./icons";

export interface CheckboxProps extends Omit<CheckboxPrimitive.CheckboxProps, "children"> {
  ref?: Ref<HTMLButtonElement>;
  label: ReactNode;
  description?: ReactNode;
}

/** Чекбокс 18 px, радиус 5, обводка и заливка accent (DESIGN.md). */
export function Checkbox({ ref, id, label, description, className, ...rest }: CheckboxProps) {
  const autoId = useId();
  const boxId = id ?? autoId;
  return (
    <div className={cn("flex items-start gap-2", className)}>
      <CheckboxPrimitive.Root
        ref={ref}
        id={boxId}
        className={cn(
          "mt-px flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-accent bg-surface",
          "data-[state=checked]:bg-accent text-text-on-primary disabled:opacity-50",
        )}
        {...rest}
      >
        <CheckboxPrimitive.Indicator>
          <CheckIcon size={14} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <div className="flex flex-col gap-0.5">
        <label htmlFor={boxId} className="text-base text-text cursor-pointer">
          {label}
        </label>
        {description && <span className="text-caption text-text-muted">{description}</span>}
      </div>
    </div>
  );
}

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps extends Omit<RadioGroupPrimitive.RadioGroupProps, "children"> {
  options: RadioOption[];
  /** Подпись группы для скринридеров. */
  "aria-label"?: string;
}

/** Радиокнопки (на макете спора нарисованы квадратами, но по смыслу это выбор одного из вариантов). */
export function RadioGroup({ options, className, ...rest }: RadioGroupProps) {
  const baseId = useId();
  return (
    <RadioGroupPrimitive.Root className={cn("flex flex-col gap-3", className)} {...rest}>
      {options.map((o) => {
        const itemId = `${baseId}-${o.value}`;
        return (
          <div key={o.value} className="flex items-start gap-2">
            <RadioGroupPrimitive.Item
              id={itemId}
              value={o.value}
              disabled={o.disabled}
              className="mt-px flex size-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-accent bg-surface disabled:opacity-50"
            >
              <RadioGroupPrimitive.Indicator className="size-2 rounded-full bg-accent" />
            </RadioGroupPrimitive.Item>
            <div className="flex flex-col gap-0.5">
              <label htmlFor={itemId} className="text-base text-text cursor-pointer">
                {o.label}
              </label>
              {o.description && <span className="text-caption text-text-muted">{o.description}</span>}
            </div>
          </div>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}
