// Панель ставок (DESIGN.md «Панель ставок», экран 02): таймер, текущая ставка, поле ставки с минимумом,
// сбор и итог, чекбокс ToS с модалкой, «Сделать ставку» и «Выкупить за N ₽».
// Требования: FR-AUC-01…07, FR-PROF-05, FR-PAY-06, FR-AUTH-06. Диаграмма: docs/diagrams/sequence/seq_01_bid.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { Link, useNavigate } from "react-router";
import { formatPercent, lotKeys, serviceFee, totalWithFee } from "@/entities/lot";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import type { LotDetail } from "@/shared/api/types";
import { LOT_STATUS_LABEL } from "@/shared/config/labels";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import { formatCountdown, formatDateTime, formatRub } from "@/shared/lib/format";
import { ENDING_SOON_MS, syncServerTime, useCountdown } from "@/shared/lib/serverClock";
import { Button, Checkbox, Field, Modal, ModalClose, Notice, SparkIcon, useToast } from "@/shared/ui";
import { bidAvailability, bidDisabledReason, parseBid, readStalePrice, stalePriceMessage } from "./bidRules";
import { TosAcceptModal } from "./TosAcceptModal";

interface BidPanelProps {
  lot: LotDetail;
  /** Поле ставки — чтобы мобильная панель внизу экрана могла перевести на него фокус. */
  inputRef?: Ref<HTMLInputElement>;
}

export function BidPanel({ lot, inputRef }: BidPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <LotTimerBox lot={lot} />
      <PriceLine lot={lot} />
      <LotOutcome lot={lot} />
      {lot.status === "ACTIVE" && <BidForm lot={lot} inputRef={inputRef} />}
    </div>
  );
}

// ---------------------------------------------------------------- таймер

/** Большой таймер от серверного ends_at (FR-AUC-07): краснеет, когда осталось меньше 3 минут. */
function LotTimerBox({ lot }: { lot: LotDetail }) {
  const scheduled = lot.status === "SCHEDULED";
  const active = lot.status === "ACTIVE";
  const left = useCountdown(scheduled ? lot.starts_at : lot.ends_at);
  useRefetchWhenTimeIsUp(lot, left);
  if (!active && !scheduled) return null;

  const endingSoon = active && left !== null && left < ENDING_SOON_MS;
  return (
    <div className="flex items-center gap-4 rounded-card border border-warning-border bg-warning-bg px-5 py-4">
      <SparkIcon size={28} className="shrink-0 text-accent" />
      <div className="flex flex-col">
        <span className="text-caption text-text-muted">{scheduled ? "До старта" : "До окончания"}</span>
        <time
          dateTime={scheduled ? lot.starts_at : lot.ends_at}
          className={cn("tabular text-[34px] font-bold leading-10.5", endingSoon ? "text-danger" : "text-text")}
        >
          {left === null ? "—" : formatCountdown(left)}
        </time>
        {scheduled && <span className="text-caption text-text-muted">Старт {formatDateTime(lot.starts_at)}</span>}
        {active && lot.extensions_count > 0 && (
          <span className="text-caption text-text-muted">Торги продлевались: {lot.extensions_count} из 3</span>
        )}
      </div>
    </div>
  );
}

/**
 * Время вышло, а лот ещё ACTIVE/SCHEDULED: сервер переведёт его тикером (FR-AUC-05) и пришлёт событие,
 * но на случай потери события перечитываем лот один раз на каждое значение срока.
 */
function useRefetchWhenTimeIsUp(lot: LotDetail, left: number | null) {
  const queryClient = useQueryClient();
  const deadline = lot.status === "SCHEDULED" ? lot.starts_at : lot.ends_at;
  const refetchedFor = useRef<string | null>(null);
  const timeUp = left !== null && left <= 0 && (lot.status === "ACTIVE" || lot.status === "SCHEDULED");
  useEffect(() => {
    if (!timeUp || refetchedFor.current === deadline) return;
    refetchedFor.current = deadline;
    const t = setTimeout(() => void queryClient.invalidateQueries({ queryKey: lotKeys.all(lot.id) }), 1500);
    return () => clearTimeout(t);
  }, [timeUp, deadline, lot.id, queryClient]);
}

// ---------------------------------------------------------------- цена

function PriceLine({ lot }: { lot: LotDetail }) {
  const { user } = useSession();
  const hasBids = lot.current_bid !== null;
  return (
    <p className="text-base text-text">
      {hasBids ? "Текущая ставка: " : "Стартовая ставка: "}
      <span className="tabular font-bold">{formatRub(lot.current_bid ?? lot.starting_bid)}</span>
      {lot.leader && (
        <>
          {" · лидер "}
          {lot.leader.id === user?.id ? <span className="font-semibold">вы</span> : `@${lot.leader.username}`}
        </>
      )}
      {lot.status === "ACTIVE" || lot.status === "SCHEDULED" ? (
        <>
          {" · шаг "}
          <span className="tabular">{formatRub(lot.min_step)}</span>
        </>
      ) : null}
    </p>
  );
}

// ---------------------------------------------------------------- итог торгов и не-публичные статусы

function LotOutcome({ lot }: { lot: LotDetail }) {
  const { user } = useSession();
  const isWinner = Boolean(user && lot.leader?.id === user.id);

  switch (lot.status) {
    case "ACTIVE":
    case "SCHEDULED":
      return null;
    case "FINISHED":
    case "BOUGHT_OUT": {
      const title =
        lot.status === "BOUGHT_OUT"
          ? `Лот выкуплен за ${formatRub(lot.current_bid ?? lot.buyout_price ?? 0)}`
          : lot.leader
            ? `Торги завершены ${formatDateTime(lot.ends_at)}`
            : "Торги завершены без ставок";
      return (
        <Notice
          tone="info"
          title={title}
          action={
            lot.order_id && isWinner ? (
              <Button asChild>
                <Link to={routes.checkout(lot.order_id)}>Оформить заказ</Link>
              </Button>
            ) : lot.order_id && lot.is_mine ? (
              <Button asChild variant="secondary">
                <Link to={routes.order(lot.order_id)}>Перейти к заказу</Link>
              </Button>
            ) : null
          }
        >
          {isWinner
            ? "Вы победили — оплатите лот в течение 24 часов, иначе заказ отменится."
            : lot.leader
              ? `Победитель — @${lot.leader.username}.`
              : "Лот можно выставить заново."}
        </Notice>
      );
    }
    case "CANCELLED":
      return <Notice tone="info" title="Лот снят с торгов">Автор отменил лот до начала ставок.</Notice>;
    case "REJECTED":
      return (
        <Notice title="Лот отклонён Модератором">
          {lot.rejection_reason ? `Причина: ${lot.rejection_reason}` : "Исправьте лот и отправьте его снова."}
        </Notice>
      );
    default:
      return (
        <Notice tone="info" title={LOT_STATUS_LABEL[lot.status]}>
          Лот виден только вам{lot.status === "PENDING_REVIEW" ? " — Модератор проверит его в течение 24 часов." : "."}
        </Notice>
      );
  }
}

// ---------------------------------------------------------------- форма ставки

function BidForm({ lot, inputRef }: { lot: LotDetail; inputRef?: Ref<HTMLInputElement> }) {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [value, setValue] = useState("");
  const [bidError, setBidError] = useState<string | null>(null);
  const [tosOpen, setTosOpen] = useState(false);
  const [buyoutOpen, setBuyoutOpen] = useState(false);

  const availability = bidAvailability(lot, user);
  const percent = lot.service_fee_percent;

  const applyLot = (next: LotDetail) => {
    syncServerTime(next.server_time);
    queryClient.setQueryData(lotKeys.detail(lot.id, user?.id ?? null), next);
    void queryClient.invalidateQueries({ queryKey: lotKeys.bids(lot.id) });
  };

  const onWon = (orderId: string | null, amount: number) => {
    toast({ title: "Лот выкуплен", description: `Оплатите ${formatRub(totalWithFee(amount, percent))} в течение 24 часов.`, tone: "success" });
    if (orderId) navigate(routes.checkout(orderId));
  };

  const handleError = (e: Error) => {
    if (!isApiError(e)) {
      setBidError(e.message);
      return;
    }
    if (e.code === "STALE_PRICE") {
      // 409 с актуальной ценой (FR-AUC-04): показываем новую цену сразу и перечитываем лот.
      const fresh = readStalePrice(e.details);
      if (fresh) {
        queryClient.setQueryData<LotDetail>(lotKeys.detail(lot.id, user?.id ?? null), (old) =>
          old ? { ...old, current_bid: fresh.current_bid, min_next_bid: fresh.min_next_bid, ends_at: fresh.ends_at } : old,
        );
        setBidError(stalePriceMessage(fresh));
      } else {
        setBidError(e.message);
      }
    } else {
      setBidError(e.message);
    }
    void queryClient.invalidateQueries({ queryKey: lotKeys.all(lot.id) });
  };

  const bid = useMutation({
    mutationFn: (amount: number) =>
      unwrap(api.POST("/lots/{lotId}/bids", { params: { path: { lotId: lot.id } }, body: { amount } })),
    onSuccess: (res) => {
      applyLot(res.lot);
      setValue("");
      if (res.lot.status === "BOUGHT_OUT") onWon(res.lot.order_id, res.bid.amount);
      else toast({ title: "Ставка принята", description: `Вы лидер торгов: ${formatRub(res.bid.amount)}.`, tone: "success" });
    },
    onError: handleError,
  });

  const buyout = useMutation({
    mutationFn: () => unwrap(api.POST("/lots/{lotId}/buyout", { params: { path: { lotId: lot.id } } })),
    onSuccess: (res) => {
      setBuyoutOpen(false);
      applyLot(res.lot);
      onWon(res.order_id, lot.buyout_price ?? 0);
    },
    onError: (e) => {
      setBuyoutOpen(false);
      handleError(e);
    },
  });

  if (availability.kind === "guest") {
    return (
      <div className="flex flex-col gap-2">
        <Button asChild fullWidth>
          <Link to={routes.login(routes.lot(lot.id))}>Войти, чтобы сделать ставку</Link>
        </Button>
        <p className="text-caption text-text-muted">Ставки и выкуп доступны после входа.</p>
      </div>
    );
  }
  if (availability.kind === "own") {
    // FR-AUTH-06: на своём лоте кнопки ставки и выкупа скрыты.
    return <Notice tone="info" title="Это ваш лот">Делать ставки и выкупать свои лоты нельзя.</Notice>;
  }

  const parsed = value.trim() ? parseBid(value, lot) : null;
  const feeBase = parsed?.ok ? parsed.amount : lot.min_next_bid;
  const reason = bidDisabledReason(availability);
  const canBid = availability.kind === "ok";
  const canBuyout =
    lot.buyout_price !== null &&
    (lot.current_bid ?? 0) < lot.buyout_price &&
    lot.my_tos_accepted &&
    (availability.kind === "ok" || availability.kind === "leader");
  const busy = bid.isPending || buyout.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canBid || busy) return;
    const result = parseBid(value, lot);
    if (!result.ok) {
      setBidError(result.error);
      return;
    }
    setBidError(null);
    bid.mutate(result.amount);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label="Ставка">
      <Field
        ref={inputRef}
        label="Ваша ставка"
        inputMode="decimal"
        autoComplete="off"
        placeholder={`от ${formatRub(lot.min_next_bid)}`}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (bidError) setBidError(null);
        }}
        disabled={availability.kind === "leader" || availability.kind === "no-tos"}
        error={bidError}
        hint={
          parsed?.ok && parsed.isBuyout
            ? `Ставка не меньше цены выкупа сработает как выкуп за ${formatRub(lot.buyout_price!)}.`
            : `Минимум ${formatRub(lot.min_next_bid)}`
        }
        className="tabular"
      />

      <dl className="flex flex-col gap-1 text-sm" aria-label="Расчёт оплаты">
        <div className="flex justify-between gap-4">
          <dt className="text-text-muted">Сервисный сбор {formatPercent(percent)}</dt>
          <dd className="tabular text-text">{formatRub(serviceFee(feeBase, percent))}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-text-muted">К оплате при победе</dt>
          <dd className="tabular font-bold text-text">{formatRub(totalWithFee(feeBase, percent))}</dd>
        </div>
      </dl>

      {lot.tos && (
        <Checkbox
          label={lot.my_tos_accepted ? `ToS автора принята (версия ${lot.tos.version})` : `Принимаю ToS автора (версия ${lot.tos.version})`}
          description={
            <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setTosOpen(true)}>
              Прочитать условия
            </button>
          }
          checked={lot.my_tos_accepted}
          disabled={lot.my_tos_accepted}
          // Галочку ставит только сервер после принятия в модалке (FR-PROF-05).
          onCheckedChange={(v) => v === true && setTosOpen(true)}
        />
      )}

      <Button type="submit" fullWidth loading={bid.isPending} disabled={!canBid || buyout.isPending} disabledReason={reason}>
        Сделать ставку
      </Button>
      {canBuyout && (
        <Button variant="secondary" fullWidth disabled={busy} onClick={() => setBuyoutOpen(true)}>
          Выкупить за {formatRub(lot.buyout_price!)}
        </Button>
      )}

      <p className="text-caption text-text-muted">
        +{formatPercent(percent)} сервисный сбор. Ставка — обязательство оплатить лот в течение 24 часов после победы.
      </p>

      <TosAcceptModal lot={lot} open={tosOpen} onOpenChange={setTosOpen} />

      {lot.buyout_price !== null && (
        <Modal
          open={buyoutOpen}
          onOpenChange={setBuyoutOpen}
          size="sm"
          title={`Выкупить за ${formatRub(lot.buyout_price)}?`}
          description="Торги сразу закончатся, и вы станете победителем. Оплатить лот нужно в течение 24 часов."
          footer={
            <>
              <ModalClose asChild>
                <Button variant="secondary">Отмена</Button>
              </ModalClose>
              <Button loading={buyout.isPending} onClick={() => buyout.mutate()}>
                Выкупить
              </Button>
            </>
          }
        >
          <dl className="flex flex-col gap-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Цена выкупа</dt>
              <dd className="tabular">{formatRub(lot.buyout_price)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Сервисный сбор {formatPercent(percent)}</dt>
              <dd className="tabular">{formatRub(serviceFee(lot.buyout_price, percent))}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Итого</dt>
              <dd className="tabular font-bold">{formatRub(totalWithFee(lot.buyout_price, percent))}</dd>
            </div>
          </dl>
        </Modal>
      )}
    </form>
  );
}
