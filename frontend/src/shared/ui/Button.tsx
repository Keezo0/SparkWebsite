import { Slot } from "@radix-ui/react-slot";
import { useId, type ButtonHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from "react";
import { cn } from "@/shared/lib/cn";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "sm";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  /** primary — одна на экран/блок; secondary — белая с обводкой border-strong. */
  variant?: Variant;
  size?: Size;
  /** Отрисовать дочерний элемент (например, <Link>) со стилями кнопки. */
  asChild?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  /**
   * Почему кнопка недоступна. Кнопка остаётся в порядке фокуса (aria-disabled),
   * а причина показывается подписью под ней (DESIGN.md, «Кнопки»).
   */
  disabledReason?: ReactNode;
  leftIcon?: ReactNode;
}

const variants: Record<Variant, string> = {
  primary: "bg-primary text-text-on-primary hover:bg-primary-hover",
  secondary: "bg-surface text-text border border-border-strong hover:bg-surface-muted",
  ghost: "bg-transparent text-text hover:bg-surface-muted",
};

const sizes: Record<Size, string> = {
  md: "h-10 px-4 text-base",
  sm: "h-8 px-3 text-sm",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth,
  className,
}: Pick<ButtonProps, "variant" | "size" | "fullWidth" | "className">) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-button font-semibold whitespace-nowrap",
    "transition-colors select-none",
    "aria-disabled:opacity-50 aria-disabled:cursor-not-allowed disabled:opacity-50 disabled:cursor-not-allowed",
    variants[variant],
    sizes[size],
    fullWidth && "w-full",
    className,
  );
}

export function Button({
  ref,
  variant,
  size,
  asChild,
  loading,
  fullWidth,
  disabled,
  disabledReason,
  leftIcon,
  className,
  children,
  onClick,
  type,
  ...rest
}: ButtonProps) {
  const hintId = useId();
  const softDisabled = Boolean(disabled && disabledReason);
  const Comp = asChild ? Slot : "button";

  const button = (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? "button")}
      className={buttonClasses({ variant, size, fullWidth, className })}
      disabled={softDisabled ? undefined : disabled || loading}
      aria-disabled={softDisabled || loading || undefined}
      aria-busy={loading || undefined}
      aria-describedby={softDisabled ? hintId : undefined}
      onClick={softDisabled || loading ? (e: MouseEvent<HTMLButtonElement>) => e.preventDefault() : onClick}
      {...rest}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <Spinner size={16} /> : leftIcon}
          {children}
        </>
      )}
    </Comp>
  );

  if (!softDisabled) return button;
  return (
    <span className={cn("inline-flex flex-col gap-1", fullWidth && "w-full")}>
      {button}
      <span id={hintId} className="text-caption text-text-muted">
        {disabledReason}
      </span>
    </span>
  );
}
