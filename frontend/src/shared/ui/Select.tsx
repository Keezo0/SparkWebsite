import { useId, type ReactNode, type Ref, type SelectHTMLAttributes } from "react";
import { cn } from "@/shared/lib/cn";
import { ChevronDownIcon } from "./icons";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  ref?: Ref<HTMLSelectElement>;
  label?: ReactNode;
  options: { value: string; label: string }[];
  containerClassName?: string;
}

/**
 * Выпадающий список (сортировка каталога). Нативный <select>: на телефоне открывается системный выбор,
 * клавиатура и скринридеры работают без доработок. Вид — как у поля ввода: 40 px, радиус 10.
 */
export function Select({ ref, id, label, options, containerClassName, className, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className={cn("flex flex-col gap-2", containerClassName)}>
      {label && (
        <label htmlFor={selectId} className="text-caption font-medium text-text">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          className={cn(
            "h-10 w-full appearance-none rounded-input border border-border bg-surface pl-3 pr-9 text-base text-text",
            className,
          )}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted" />
      </div>
    </div>
  );
}
