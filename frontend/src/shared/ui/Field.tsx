import { useId, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { cn } from "@/shared/lib/cn";

interface FieldShellProps {
  id: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Метка 12/500 над полем с отступом 8, подсказка или ошибка под полем (DESIGN.md, «Форма и отступы»). */
function FieldShell({ id, label, hint, error, className, children }: FieldShellProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label && (
        <label htmlFor={id} className="text-caption font-medium text-text">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-caption text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const controlBase =
  "w-full rounded-input border bg-surface px-3 text-base text-text placeholder:text-text-muted " +
  "transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

function describedBy(id: string, error: unknown, hint: unknown) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  containerClassName?: string;
}

/** Поле ввода 40 px, радиус 10. */
export function Field({ ref, id, label, hint, error, containerClassName, className, ...rest }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} className={containerClassName}>
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={cn(controlBase, "h-10", error ? "border-danger" : "border-border", className)}
        {...rest}
      />
    </FieldShell>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  containerClassName?: string;
  /** Показывать счётчик «n / maxLength». */
  showCount?: boolean;
}

export function Textarea({
  ref,
  id,
  label,
  hint,
  error,
  containerClassName,
  className,
  showCount,
  maxLength,
  value,
  rows = 4,
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const count = typeof value === "string" ? value.length : undefined;
  return (
    <FieldShell
      id={fieldId}
      label={label}
      error={error}
      hint={
        showCount && maxLength && count !== undefined ? (
          <span className="flex justify-between gap-4">
            <span>{hint}</span>
            <span className="tabular">
              {count} / {maxLength}
            </span>
          </span>
        ) : (
          hint
        )
      }
      className={containerClassName}
    >
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint || showCount)}
        className={cn(controlBase, "min-h-27.5 py-2.5 resize-y", error ? "border-danger" : "border-border", className)}
        {...rest}
      />
    </FieldShell>
  );
}
