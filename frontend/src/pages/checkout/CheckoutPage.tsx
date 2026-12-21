// Оформление заказа — экран 06_checkout (FR-ORD-02, FR-PAY-06). Победитель заполняет бриф (YCH и
// Коммишен), видит сумму со сбором и уходит на страницу оплаты ЮKassa. Дедлайн оплаты — 24 часа по
// серверным часам (FR-ORD-01, FR-ORD-03): после него заказ отменяется, а в профиле появляется отметка.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { z } from "zod";
import { formatPercent } from "@/entities/lot";
import { needsBrief, OrderNotFound, OrderSkeleton, orderDetailQuery, useOrderMutation } from "@/entities/order";
import { FileUploader } from "@/features/file-upload/FileUploader";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import { checkImage, IMAGE_ACCEPT } from "@/shared/api/files";
import type { FileRef, OrderDetail } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";
import { applyServerErrors } from "@/shared/lib/forms";
import { formatCountdown, formatDateTime, formatRub } from "@/shared/lib/format";
import { useCountdown } from "@/shared/lib/serverClock";
import { Button, ErrorState, Field, Notice, PageTitle, Panel, Textarea } from "@/shared/ui";

export function CheckoutPage() {
  const { orderId = "" } = useParams();
  const query = useQuery(orderDetailQuery(orderId));

  if (query.isPending) return <OrderSkeleton label="Загрузка заказа" />;
  if (query.isError && query.data === undefined) {
    if (isApiError(query.error) && query.error.status === 404) return <OrderNotFound />;
    return (
      <ErrorState
        title="Заказ не загрузился"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }
  const order = query.data;
  // Оплачивает только победитель; Автору и Модератору здесь делать нечего.
  if (order.my_role !== "buyer") return <OrderNotFound />;
  if (order.status !== "AWAITING_PAYMENT") return <AlreadyHandled order={order} />;
  // key: форма брифа берёт значения по умолчанию один раз — для другого заказа нужна новая форма.
  return <Checkout key={order.id} order={order} />;
}

function AlreadyHandled({ order }: { order: OrderDetail }) {
  const unpaid = order.status === "CANCELLED" && order.cancel_reason_type === "UNPAID";
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <PageTitle>{unpaid ? "Срок оплаты истёк" : "Заказ уже оплачен"}</PageTitle>
      <p className="text-base text-text-muted">
        {unpaid
          ? "Заказ отменён: оплата не поступила за 24 часа. Автор может выставить лот заново."
          : "Следите за этапами работы на странице заказа."}
      </p>
      <Button asChild>
        <Link to={routes.order(order.id)}>Открыть заказ</Link>
      </Button>
    </div>
  );
}

const briefSchema = (isYch: boolean) =>
  z
    .object({
      text: z.string().trim().min(1, "Опишите, что нарисовать").max(2000, "Не больше 2000 символов"),
      references: z.array(z.custom<FileRef>()).max(5, "Не больше 5 референсов"),
      deadline_wish: z.string().trim().max(200, "Не больше 200 символов"),
    })
    .refine((v) => !isYch || v.references.length > 0, {
      path: ["references"],
      message: "Для YCH нужен референс персонажа",
    });

type BriefValues = z.infer<ReturnType<typeof briefSchema>>;

function Checkout({ order }: { order: OrderDetail }) {
  const navigate = useNavigate();
  const withBrief = needsBrief(order);
  const isYch = order.lot.category === "YCH";
  const left = useCountdown(order.payment_deadline);
  const expired = left !== null && left <= 0;
  const [failure, setFailure] = useState<string | null>(null);

  const form = useForm<BriefValues>({
    resolver: zodResolver(briefSchema(isYch)),
    defaultValues: {
      text: order.brief?.text ?? "",
      references: order.brief?.references ?? [],
      deadline_wish: order.brief?.deadline_wish ?? "",
    },
  });
  const text = useWatch({ control: form.control, name: "text" });

  // Референсы из сохранённого брифа показываются по приватной ссылке на 15 минут. Заказ перечитывается
  // раз в 10 минут и при возврате на вкладку — подставляем в форму свежие ссылки, не трогая выбор
  // пользователя (порядок, удалённые и только что добавленные файлы остаются как есть).
  useEffect(() => {
    const fresh = new Map((order.brief?.references ?? []).map((f) => [f.id, f]));
    const current = form.getValues("references");
    if (!current.some((f) => fresh.has(f.id) && fresh.get(f.id)!.url !== f.url)) return;
    form.setValue(
      "references",
      current.map((f) => fresh.get(f.id) ?? f),
      { shouldDirty: false, shouldValidate: false },
    );
  }, [order.brief, form]);

  const saveBrief = useOrderMutation(order.id, (values: BriefValues) =>
    unwrap(
      api.PUT("/orders/{orderId}/brief", {
        params: { path: { orderId: order.id } },
        body: {
          text: values.text,
          reference_file_ids: values.references.map((f) => f.id),
          deadline_wish: values.deadline_wish || undefined,
        },
      }),
    ),
  );
  const [paying, setPaying] = useState(false);
  const [uploading, setUploading] = useState(false); // файл ещё грузится — отправлять рано

  async function pay() {
    setPaying(true);
    try {
      const { confirmation_url } = await unwrap(
        api.POST("/orders/{orderId}/pay", { params: { path: { orderId: order.id } } }),
      );
      // Страница оплаты ЮKassa — внешняя; после неё ЮKassa возвращает на страницу заказа (return_url).
      if (confirmation_url.startsWith("/")) navigate(confirmation_url);
      else window.location.assign(confirmation_url);
    } catch (e) {
      setFailure(isApiError(e) ? e.message : "Не удалось перейти к оплате. Попробуйте ещё раз.");
      setPaying(false);
    }
  }

  function onPay() {
    // Enter в поле брифа отправляет форму в обход кнопки — повторяем её блокировки: файл ещё грузится
    // (бриф ушёл бы без референса), срок истёк или оплата уже начата (второй запрос /pay).
    if (expired || uploading || paying || saveBrief.isPending) return;
    setFailure(null);
    if (!withBrief) {
      void pay();
      return;
    }
    void form.handleSubmit(async (values) => {
      try {
        await saveBrief.mutateAsync(values);
      } catch (e) {
        setFailure(
          applyServerErrors(e, form.setError, {
            fields: ["text", "references", "deadline_wish"],
            fieldMap: { reference_file_ids: "references" },
          }),
        );
        return;
      }
      await pay();
    })();
  }

  const percent = order.amount > 0 ? Math.round((order.service_fee / order.amount) * 10000) / 100 : 0;
  const busy = saveBrief.isPending || paying;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Вы выиграли лот — оформите заказ</PageTitle>
      <Notice role="status" title={expired ? "Срок оплаты истёк" : undefined}>
        {expired ? (
          "Заказ скоро отменится автоматически, а в профиле появится отметка о неоплате."
        ) : (
          <>
            Оплатите до <span className="tabular">{formatDateTime(order.payment_deadline)}</span> — осталось{" "}
            <span className="tabular font-semibold">{left === null ? "—" : formatCountdown(left)}</span>. Без оплаты
            заказ отменится, а в профиле появится отметка о неоплате.
          </>
        )}
      </Notice>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {withBrief ? (
          <Panel className="flex flex-col gap-5">
            <h2 className="text-xl font-semibold text-text">Бриф</h2>
            <form noValidate className="flex flex-col gap-5" onSubmit={(e) => {
                e.preventDefault();
                onPay();
              }}
            >
              <Textarea
                label="Описание"
                placeholder="Что нарисовать: персонаж, поза, детали (до 2000 символов)"
                rows={6}
                maxLength={2000}
                showCount
                value={text}
                error={form.formState.errors.text?.message}
                {...form.register("text")}
              />
              <Controller
                control={form.control}
                name="references"
                render={({ field, fieldState }) => (
                  <FileUploader
                    label="Референсы"
                    hint={
                      isYch
                        ? "Перетащите изображения: до 5 файлов по 10 МБ. Для YCH референс персонажа обязателен"
                        : "Перетащите изображения: до 5 файлов по 10 МБ"
                    }
                    purpose="BRIEF_REFERENCE"
                    onBusyChange={setUploading}
                    extra={{ order_id: order.id }}
                    max={5}
                    accept={IMAGE_ACCEPT}
                    check={(file) => checkImage(file, 10)}
                    value={field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                    disabled={busy}
                  />
                )}
              />
              <Field
                label="Пожелания по срокам"
                placeholder="например: к 20 декабря"
                maxLength={200}
                error={form.formState.errors.deadline_wish?.message}
                {...form.register("deadline_wish")}
              />
            </form>
          </Panel>
        ) : (
          <Panel className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold text-text">Бриф не нужен</h2>
            <p className="text-base text-text-muted">
              Это адопт: после оплаты Автор передаст файлы персонажа, а вы подтвердите получение.
            </p>
          </Panel>
        )}

        <Panel className="flex flex-col gap-5" aria-labelledby="summary-heading">
          <h2 id="summary-heading" className="sr-only">
            Сводка заказа
          </h2>
          <div className="flex items-center gap-3">
            {order.lot.preview_url ? (
              <img
                src={order.lot.preview_url}
                alt=""
                className="size-16 shrink-0 rounded-card border border-border object-cover"
              />
            ) : (
              <div className="size-16 shrink-0 rounded-card bg-surface-muted" aria-hidden />
            )}
            <p className="min-w-0 text-base text-text">
              <Link to={routes.lot(order.lot.id)} className="font-semibold hover:text-primary hover:underline">
                {order.lot.title}
              </Link>{" "}
              ·{" "}
              <Link to={routes.artist(order.artist.username)} className="text-text-muted hover:text-primary">
                @{order.artist.username}
              </Link>
            </p>
          </div>
          <dl className="flex flex-col gap-2 text-base">
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Итоговая ставка</dt>
              <dd className="tabular text-text">{formatRub(order.amount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Сервисный сбор {formatPercent(percent)}</dt>
              <dd className="tabular text-text">{formatRub(order.service_fee)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
              <dt className="text-text">Итого</dt>
              <dd className="tabular text-text">{formatRub(order.total)}</dd>
            </div>
          </dl>
          <p className="text-caption text-text-muted">
            Деньги удерживаются ЮKassa и уходят Автору только после того, как вы утвердите результат.
          </p>
          {failure && (
            <p role="alert" className="text-base text-danger">
              {failure}
            </p>
          )}
          <Button fullWidth onClick={onPay} loading={busy} disabled={expired || uploading}>
            Перейти к оплате (ЮKassa)
          </Button>
        </Panel>
      </div>
    </div>
  );
}
