// Создание и исправление лота (экран 10_new_lot): FR-LOT-01/02, FR-AUTH-03. Черновик сохраняется неполным;
// «Отправить на модерацию» сохраняет лот и переводит его в PENDING_REVIEW — только при заполненных
// ToS и способе выплат. Отклонённый лот при исправлении возвращается в черновик (FR-LOT-03).
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { lotDetailQuery, myLotKeys } from "@/entities/lot";
import { useSession } from "@/entities/session";
import { FileUploader } from "@/features/file-upload/FileUploader";
import { api, unwrap } from "@/shared/api/client";
import { isApiError } from "@/shared/api/errors";
import { checkImage, IMAGE_ACCEPT } from "@/shared/api/files";
import type { LotCategory, LotDetail } from "@/shared/api/types";
import { CATEGORY_LABEL } from "@/shared/config/labels";
import { routes } from "@/shared/config/routes";
import { applyServerErrors } from "@/shared/lib/forms";
import {
  Button,
  Checkbox,
  ErrorState,
  Field,
  Notice,
  PageTitle,
  Panel,
  SegmentedControl,
  Skeleton,
  Textarea,
  useToast,
} from "@/shared/ui";
import { draftSchema, emptyLotForm, formToLotInput, lotToForm, MAX_PREVIEWS, submitSchema, type LotFormValues } from "./lotForm";

const CATEGORIES: LotCategory[] = ["ADOPT", "YCH", "COMMISSION"];

/** /dashboard/lots/new */
export function NewLotPage() {
  return <LotForm lot={null} />;
}

/** /dashboard/lots/:id/edit — черновик или отклонённый лот. */
export function EditLotPage() {
  const { id = "" } = useParams();
  const { user } = useSession();
  const query = useQuery(lotDetailQuery(id, user?.id ?? null));

  if (query.isPending) {
    return (
      <div className="flex max-w-190 flex-col gap-4" role="status" aria-label="Загрузка лота">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-150 rounded-panel" />
      </div>
    );
  }
  // Ошибка фонового обновления не убирает уже загруженный лот — иначе пропали бы правки в форме.
  if ((query.isError && query.data === undefined) || !query.data.is_mine) {
    const notFound = query.data !== undefined || (isApiError(query.error) && query.error.status === 404);
    return (
      <ErrorState
        title={notFound ? "Лот не найден" : "Лот не загрузился"}
        description={notFound ? "Возможно, он удалён или принадлежит другому Автору." : query.error?.message}
        action={
          <Button asChild variant="secondary">
            <Link to={routes.myLots()}>К моим лотам</Link>
          </Button>
        }
      />
    );
  }
  const lot = query.data;
  if (lot.status !== "DRAFT" && lot.status !== "REJECTED") {
    return (
      <div className="flex max-w-190 flex-col gap-6">
        <PageTitle>{lot.title}</PageTitle>
        <Notice
          tone="info"
          title="Лот уже отправлен — изменить его нельзя"
          action={
            <Button asChild variant="secondary">
              <Link to={routes.lot(lot.id)}>Открыть лот</Link>
            </Button>
          }
        >
          После отправки на модерацию лот не редактируется. Пока на него нет ставок, его можно отменить в разделе «Мои лоты».
        </Notice>
      </div>
    );
  }
  return <LotForm key={lot.id} lot={lot} />;
}

function LotForm({ lot }: { lot: LotDetail | null }) {
  const { user } = useSession();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const mode = useRef<"draft" | "submit">("draft");
  const [action, setAction] = useState<"draft" | "submit">("draft");
  const [uploading, setUploading] = useState(false); // файл ещё грузится — отправлять рано
  /** Лот уже создан на сервере (после первого сохранения повторные идут через PATCH). */
  const savedId = useRef<string | null>(lot?.id ?? null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LotFormValues>({
    defaultValues: lot ? lotToForm(lot) : emptyLotForm(),
    // Одна форма, две проверки: черновику нужны только категория и название, модерации — весь лот.
    resolver: (values, ctx, options) =>
      (zodResolver(mode.current === "submit" ? submitSchema : draftSchema) as Resolver<LotFormValues>)(values, ctx, options),
  });
  const category = useWatch({ control, name: "category" });

  const blocker = !user?.has_tos
    ? "Сначала заполните ToS"
    : !user.payout_method
      ? "Сначала привяжите способ выплат"
      : null;

  async function persist(values: LotFormValues): Promise<LotDetail> {
    const body = formToLotInput(values);
    const id = savedId.current;
    const saved = id
      ? await unwrap(api.PATCH("/lots/{lotId}", { params: { path: { lotId: id } }, body }))
      : await unwrap(api.POST("/lots", { body }));
    savedId.current = saved.id;
    void queryClient.invalidateQueries({ queryKey: myLotKeys.all });
    void queryClient.invalidateQueries({ queryKey: ["lot", saved.id] });
    return saved;
  }

  const showServerError = (e: unknown) => {
    const message = applyServerErrors(e, setError, {
      fields: ["category", "title", "description", "previews", "tags", "starting_bid", "min_step", "buyout_price", "starts_at", "ends_at"],
      fieldMap: { preview_file_ids: "previews" },
    });
    setFormError(message);
  };

  const saveDraft = async (values: LotFormValues) => {
    setFormError(null);
    try {
      const saved = await persist(values);
      toast({ title: "Черновик сохранён", tone: "success" });
      if (!lot) navigate(routes.editLot(saved.id), { replace: true });
    } catch (e) {
      showServerError(e);
    }
  };

  const submit = async (values: LotFormValues) => {
    setFormError(null);
    try {
      const saved = await persist(values);
      await unwrap(api.POST("/lots/{lotId}/submit", { params: { path: { lotId: saved.id } } }));
      void queryClient.invalidateQueries({ queryKey: myLotKeys.all });
      toast({ title: "Лот отправлен на модерацию", description: "Модератор проверит его в течение 24 часов.", tone: "success" });
      navigate(`${routes.myLots()}?tab=review`);
    } catch (e) {
      showServerError(e);
    }
  };

  const onSaveDraft = () => {
    mode.current = "draft";
    setAction("draft");
    void handleSubmit(saveDraft)();
  };
  const onSubmitForReview = () => {
    mode.current = "submit";
    setAction("submit");
    void handleSubmit(submit)();
  };

  const descriptionHint =
    category === "ADOPT"
      ? "Опишите персонажа и что входит в передачу: форматы, размеры, права."
      : "Что входит в работу и чего вы не рисуете. После победы отказаться от брифа нельзя — только отменить заказ с полным возвратом.";

  return (
    <div className="flex max-w-190 flex-col gap-6">
      <PageTitle>{lot ? "Исправить лот" : "Новый лот"}</PageTitle>

      {lot?.status === "REJECTED" && lot.rejection_reason && (
        <Notice title="Лот отклонён Модератором">
          Причина: {lot.rejection_reason} Исправьте лот и отправьте снова.
        </Notice>
      )}

      <Panel>
        <form onSubmit={(e) => e.preventDefault()} noValidate className="flex flex-col gap-5" aria-label="Лот">
          <div className="flex flex-col gap-2">
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <SegmentedControl<LotCategory | "">
                  label="Категория"
                  value={field.value}
                  onValueChange={field.onChange}
                  options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
                />
              )}
            />
            {errors.category && (
              <p role="alert" className="text-caption text-danger">
                {errors.category.message}
              </p>
            )}
          </div>

          <Field label="Название" hint="До 100 символов" maxLength={100} error={errors.title?.message} {...register("title")} />

          <Controller
            control={control}
            name="description"
            render={({ field }) => (
              <Textarea
                label="Описание"
                hint={descriptionHint}
                placeholder="Что входит в работу и чего вы не рисуете"
                maxLength={3000}
                showCount
                rows={6}
                error={errors.description?.message}
                {...field}
              />
            )}
          />

          <Controller
            control={control}
            name="previews"
            render={({ field }) => (
              <FileUploader
                label={`Превью (1–${MAX_PREVIEWS} изображений)`}
                hint="Перетащите изображения: JPG, PNG или WebP до 20 МБ. Только ваши собственные работы."
                purpose="LOT_PREVIEW"
                onBusyChange={setUploading}
                max={MAX_PREVIEWS}
                accept={IMAGE_ACCEPT}
                check={(f) => checkImage(f)}
                value={field.value}
                onChange={field.onChange}
                error={errors.previews?.message}
              />
            )}
          />

          <Field label="Теги" hint="Через запятую, до 10" placeholder="фэнтези, лес" error={errors.tags?.message} {...register("tags")} />

          <Controller
            control={control}
            name="is_nsfw"
            render={({ field }) => (
              <Checkbox
                label="NSFW-контент"
                description="Превью будут размыты, пока зритель не подтвердит возраст 18+."
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
              />
            )}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Стартовая ставка, ₽" inputMode="decimal" placeholder="500" error={errors.starting_bid?.message} {...register("starting_bid")} />
            <Field label="Минимальный шаг, ₽" inputMode="decimal" placeholder="100" error={errors.min_step?.message} {...register("min_step")} />
            <Field
              label="Цена выкупа, ₽"
              hint="Необязательно"
              inputMode="decimal"
              placeholder="3000"
              error={errors.buyout_price?.message}
              {...register("buyout_price")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Начало торгов" type="datetime-local" error={errors.starts_at?.message} {...register("starts_at")} />
            <Field
              label="Окончание"
              hint="От 1 часа до 14 суток после начала"
              type="datetime-local"
              error={errors.ends_at?.message}
              {...register("ends_at")}
            />
          </div>

          {blocker ? (
            <Notice
              title="Перед отправкой заполните ToS и привяжите способ выплат"
              action={
                <div className="flex flex-wrap gap-2">
                  {!user?.has_tos && (
                    <Button asChild variant="secondary" size="sm">
                      <Link to={routes.tos()}>Заполнить ToS</Link>
                    </Button>
                  )}
                  {!user?.payout_method && (
                    <Button asChild variant="secondary" size="sm">
                      <Link to={routes.profile()}>Привязать выплаты</Link>
                    </Button>
                  )}
                </div>
              }
            >
              Без них кнопка «Отправить на модерацию» недоступна. Черновик можно сохранить уже сейчас.
            </Notice>
          ) : null}
          <p className="text-sm text-text-muted">
            Модерация занимает до 24 часов. После одобрения лот нельзя редактировать — только отменить, пока нет ставок.
          </p>

          {formError && (
            <Notice role="alert" title="Лот не сохранён">
              {formError}
            </Notice>
          )}

          <div className="flex flex-wrap items-start gap-3">
            <Button variant="secondary" loading={isSubmitting && action === "draft"} disabled={isSubmitting || uploading} onClick={onSaveDraft}>
              Сохранить черновик
            </Button>
            <Button
              loading={isSubmitting && action === "submit"}
              disabled={Boolean(blocker) || isSubmitting || uploading}
              disabledReason={blocker}
              onClick={onSubmitForReview}
            >
              Отправить на модерацию
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
