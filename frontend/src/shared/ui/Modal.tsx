import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Button } from "./Button";
import { CloseIcon } from "./icons";

export interface ModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Кнопка, открывающая модалку (необязательно — можно управлять open). */
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Кнопки действий внизу. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const widths = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl" };

/** Модальное окно на Radix Dialog: фокус-ловушка, Esc, возврат фокуса. */
export function Modal({ open, onOpenChange, trigger, title, description, children, footer, size = "md" }: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-text/40" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col",
            "rounded-panel border border-border bg-surface shadow-popover",
            widths[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 p-6 pb-0">
            <div className="flex flex-col gap-1">
              <Dialog.Title className="text-display-sm font-semibold text-text">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="text-base text-text-muted">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Закрыть"
              className="-mr-2 -mt-1 rounded-button p-2 text-text-muted hover:bg-surface-muted hover:text-text"
            >
              <CloseIcon />
            </Dialog.Close>
          </div>
          {children && <div className="overflow-y-auto px-6 pt-4 text-base text-text">{children}</div>}
          <div className="flex flex-wrap justify-end gap-3 p-6">{footer}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const ModalClose = Dialog.Close;

export interface ConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Поля формы внутри диалога (например, причина отмены). */
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  loading?: boolean;
  /** Ошибка действия — показывается над кнопками. */
  error?: ReactNode;
}

/** Подтверждение необратимого действия: «Отменить лот», «Удалить работу», «Отменить заказ». */
export function ConfirmModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = "Отмена",
  onConfirm,
  loading,
  error,
}: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          {error && (
            <p role="alert" className="w-full text-caption text-danger">
              {error}
            </p>
          )}
          <Dialog.Close asChild>
            <Button variant="secondary">{cancelLabel}</Button>
          </Dialog.Close>
          <Button onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
