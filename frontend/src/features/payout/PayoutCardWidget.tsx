import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui";

const mocksEnabled = import.meta.env.DEV && import.meta.env.VITE_API_MOCKS !== "false";

interface PayoutCardWidgetProps {
  /** Виджет вернул синоним карты (FR-PAY-02: номер карты до платформы не доходит). */
  onSynonym: (synonym: string) => void;
  /** Синоним получен, но профиль ещё не сохранён. */
  pending: boolean;
  disabled?: boolean;
}

/**
 * Место под виджет ЮKassa для привязки карты выплат (FR-PAY-05). Сам виджет подключается вместе с
 * интеграцией ЮKassa (этап Б6): он рисует форму карты внутри этого блока и отдаёт синоним через onSynonym.
 * На моках вместо формы — кнопка с тестовым синонимом, чтобы пройти сценарий целиком.
 */
export function PayoutCardWidget({ onSynonym, pending, disabled }: PayoutCardWidgetProps) {
  return (
    <div
      className={cn(
        "flex min-h-35 flex-col items-center justify-center gap-3 rounded-button bg-placeholder p-4 text-center",
        disabled && "opacity-50",
      )}
      aria-disabled={disabled || undefined}
    >
      <p className="text-sm text-text-muted">Виджет ЮKassa для ввода банковской карты</p>
      {pending ? (
        <p className="text-sm font-medium text-text" role="status">
          Карта получена — нажмите «Сохранить», чтобы привязать её
        </p>
      ) : (
        mocksEnabled && (
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onSynonym("mock-card-synonym-4242")}>
            Привязать тестовую карту
          </Button>
        )
      )}
    </div>
  );
}
