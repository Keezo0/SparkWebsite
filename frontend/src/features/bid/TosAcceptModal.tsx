// Принятие ToS Автора для лота (FR-PROF-05, UC-07): краткие тезисы, полный текст, кнопка «Принимаю условия».
// Сервер сохраняет факт в tos_acceptances; если Автор успел обновить ToS — 409 TOS_OUTDATED,
// и мы показываем новую версию.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { lotKeys } from "@/entities/lot";
import { TosText, TosTheses, tosVersionLabel } from "@/entities/tos";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import type { LotDetail } from "@/shared/api/types";
import { Button, Modal, ModalClose, Notice } from "@/shared/ui";

interface TosAcceptModalProps {
  lot: LotDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccepted?: () => void;
}

export function TosAcceptModal({ lot, open, onOpenChange, onAccepted }: TosAcceptModalProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const tos = lot.tos;

  const accept = useMutation({
    mutationFn: (tosVersionId: string) =>
      unwrap(api.POST("/lots/{lotId}/tos-accept", { params: { path: { lotId: lot.id } }, body: { tos_version_id: tosVersionId } })),
    onSuccess: () => {
      // Обновляем флаг сразу, не дожидаясь перечитывания лота.
      queryClient.setQueriesData<LotDetail>({ queryKey: lotKeys.all(lot.id) }, (old) =>
        old && "my_tos_accepted" in old ? { ...old, my_tos_accepted: true } : old,
      );
      void queryClient.invalidateQueries({ queryKey: lotKeys.all(lot.id) });
      onOpenChange(false);
      onAccepted?.();
    },
    onError: (e) => {
      setError(e.message);
      // Версия устарела — подтягиваем актуальную ToS, модалка покажет её.
      if (isApiError(e) && e.code === "TOS_OUTDATED") void queryClient.invalidateQueries({ queryKey: lotKeys.all(lot.id) });
    },
  });

  if (!tos) return null;

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
      size="lg"
      title={`Условия автора (ToS), версия ${tos.version}`}
      description="Ставка — обязательство: при победе лот нужно оплатить в течение 24 часов. После оплаты заказ может отменить только Автор — с полным возвратом денег."
      footer={
        <>
          <ModalClose asChild>
            <Button variant="secondary">Отмена</Button>
          </ModalClose>
          <Button loading={accept.isPending} onClick={() => accept.mutate(tos.id)}>
            Принимаю условия
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-1">
        {error && (
          <Notice role="alert" title="Условия не приняты">
            {error}
          </Notice>
        )}
        <section aria-label="Кратко" className="rounded-card bg-surface-muted p-4">
          <TosTheses tos={tos} />
        </section>
        <section aria-labelledby="tos-full-text" className="flex flex-col gap-2">
          <h3 id="tos-full-text" className="text-lg font-semibold text-text">
            Полный текст
          </h3>
          <p className="text-caption text-text-muted">{tosVersionLabel(tos)}</p>
          <TosText tos={tos} />
        </section>
      </div>
    </Modal>
  );
}
