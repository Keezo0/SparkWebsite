import { useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Button, Modal, ModalClose, StatusBadge } from "@/shared/ui";
import { confirmAge, useAgeConfirmed } from "./ageConfirmation";

interface NsfwGateProps {
  nsfw: boolean;
  children: ReactNode;
  /** Что скрыто — для подписи кнопки: «Показать работу „Лиса“». */
  subject?: string;
  className?: string;
  /** Компактная кнопка для мелких плиток. */
  compact?: boolean;
}

/**
 * NSFW-контент размыт по умолчанию и открывается кнопкой «Показать» (FR-PROF-03).
 * Перед первым показом — подтверждение 18+; дальше «Показать» открывает сразу.
 * Пока контент скрыт, он недоступен с клавиатуры и для скринридера (inert).
 */
export function NsfwGate({ nsfw, children, subject, className, compact }: NsfwGateProps) {
  const ageConfirmed = useAgeConfirmed();
  const [revealed, setRevealed] = useState(false);
  const [askAge, setAskAge] = useState(false);

  if (!nsfw || revealed) return <div className={className}>{children}</div>;

  const show = () => (ageConfirmed ? setRevealed(true) : setAskAge(true));

  return (
    <div className={cn("relative overflow-hidden", className)}>
      <div inert aria-hidden="true" className="pointer-events-none scale-110 blur-xl">
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center">
        <StatusBadge>NSFW</StatusBadge>
        <Button
          size="sm"
          variant="secondary"
          onClick={show}
          aria-label={subject ? `Показать NSFW: ${subject}` : undefined}
          className={compact ? "h-7 px-2" : undefined}
        >
          Показать
        </Button>
      </div>
      <Modal
        open={askAge}
        onOpenChange={setAskAge}
        title="Вам есть 18 лет?"
        description="Работа отмечена как NSFW. Подтвердите возраст — больше спрашивать не будем, а такие работы будут открываться кнопкой «Показать»."
        size="sm"
        footer={
          <>
            <ModalClose asChild>
              <Button variant="secondary">Отмена</Button>
            </ModalClose>
            <Button
              onClick={() => {
                confirmAge();
                setAskAge(false);
                setRevealed(true);
              }}
            >
              Мне есть 18
            </Button>
          </>
        }
      />
    </div>
  );
}
