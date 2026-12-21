// Портфолио Автора (экран 12_portfolio), FR-PROF-02: изображение JPG/PNG/WebP до 20 МБ, название, до 10 тегов,
// флаг NSFW, необязательная привязка к лоту; 24 работы на страницу. Публичная витрина — на /artist/:username.
import { zodResolver } from "@hookform/resolvers/zod";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { artistKeys } from "@/entities/artist";
import { useSession } from "@/entities/session";
import { FileUploader } from "@/features/file-upload/FileUploader";
import { api, unwrap } from "@/shared/api/client";
import { checkImage, IMAGE_ACCEPT } from "@/shared/api/files";
import type { FileRef, PortfolioItem } from "@/shared/api/types";
import { applyServerErrors } from "@/shared/lib/forms";
import { parseTags } from "@/shared/lib/tags";
import {
  Button,
  Checkbox,
  ConfirmModal,
  EmptyState,
  ErrorState,
  Field,
  LoadMore,
  Modal,
  ModalClose,
  Notice,
  PageTitle,
  Select,
  Skeleton,
  StatusBadge,
  useToast,
} from "@/shared/ui";

const myPortfolioKey = ["my-portfolio"] as const;

export function PortfolioPage() {
  const [editing, setEditing] = useState<PortfolioItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<PortfolioItem | null>(null);
  const query = useInfiniteQuery({
    queryKey: myPortfolioKey,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/me/portfolio", { params: { query: { cursor: pageParam } } })),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });

  let content;
  if (query.isPending) {
    content = (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" role="status" aria-label="Загрузка портфолио">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-card" />
        ))}
      </div>
    );
  } else if (query.isError && query.data === undefined) {
    content = (
      <ErrorState
        title="Портфолио не загрузилось"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  } else {
    const items = query.data.pages.flatMap((p) => p.items);
    content =
      items.length === 0 ? (
        <EmptyState
          title="Работ пока нет"
          description="Добавьте работы — они появятся в публичном профиле и помогут Клиентам выбрать вас."
          action={<Button onClick={() => setEditing("new")}>Добавить работу</Button>}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Работы">
            {items.map((item) => (
              <li key={item.id}>
                <WorkCard item={item} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
              </li>
            ))}
          </ul>
          <LoadMore query={query} />
        </div>
      );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Портфолио</PageTitle>
        <Button onClick={() => setEditing("new")}>Добавить работу</Button>
      </div>
      {content}
      {editing && <WorkModal key={editing === "new" ? "new" : editing.id} item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <DeleteWorkModal item={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function WorkCard({ item, onEdit, onDelete }: { item: PortfolioItem; onEdit: () => void; onDelete: () => void }) {
  return (
    <article className="flex flex-col gap-2 rounded-card border border-border bg-surface p-2">
      <div className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-button bg-placeholder">
        {item.image_url ? (
          <img src={item.image_url} alt={item.title} loading="lazy" className="size-full object-cover" />
        ) : (
          <span className="px-2 text-center text-sm text-text-muted">Изображение</span>
        )}
        {item.is_nsfw && <StatusBadge className="absolute left-2 top-2">NSFW</StatusBadge>}
      </div>
      <h2 className="truncate px-1 text-base font-semibold text-text">{item.title}</h2>
      <div className="flex flex-wrap gap-2 px-1 pb-1">
        <Button variant="secondary" size="sm" onClick={onEdit} aria-label={`Изменить «${item.title}»`}>
          Изменить
        </Button>
        <Button variant="ghost" size="sm" onClick={onDelete} aria-label={`Удалить «${item.title}»`}>
          Удалить
        </Button>
      </div>
    </article>
  );
}

const schema = z.object({
  file: z.array(z.custom<FileRef>()),
  title: z.string().trim().min(1, "Введите название").max(100, "Не больше 100 символов"),
  tags: z.string().refine((s) => parseTags(s).length <= 10, "Не больше 10 тегов"),
  is_nsfw: z.boolean(),
  lot_id: z.string(),
});
type Values = z.infer<typeof schema>;

function useInvalidatePortfolio() {
  const queryClient = useQueryClient();
  const { user } = useSession();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: myPortfolioKey }),
      user ? queryClient.invalidateQueries({ queryKey: artistKeys.portfolio(user.username) }) : null,
    ]);
}

/** Добавление (item = null) и изменение работы. Файл у существующей работы не меняется — только данные. */
function WorkModal({ item, onClose }: { item: PortfolioItem | null; onClose: () => void }) {
  const { toast } = useToast();
  const invalidate = useInvalidatePortfolio();
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false); // файл ещё грузится — отправлять рано
  const myLots = useQuery({
    queryKey: ["my-lots", "for-portfolio"],
    queryFn: () => unwrap(api.GET("/me/lots", { params: { query: { limit: 50 } } })),
  });

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(
      item ? schema : schema.refine((v) => v.file.length === 1, { path: ["file"], message: "Загрузите изображение" }),
    ),
    defaultValues: {
      file: [],
      title: item?.title ?? "",
      tags: item?.tags.join(", ") ?? "",
      is_nsfw: item?.is_nsfw ?? false,
      lot_id: item?.lot_id ?? "",
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const data = { title: v.title.trim(), tags: parseTags(v.tags), is_nsfw: v.is_nsfw };
    try {
      if (item) {
        await unwrap(
          api.PATCH("/me/portfolio/{itemId}", {
            params: { path: { itemId: item.id } },
            body: { ...data, lot_id: v.lot_id || null },
          }),
        );
        toast({ title: "Работа сохранена", tone: "success" });
      } else {
        await unwrap(
          api.POST("/me/portfolio", { body: { ...data, file_id: v.file[0]!.id, lot_id: v.lot_id || undefined } }),
        );
        toast({ title: "Работа добавлена", tone: "success" });
      }
      await invalidate();
      onClose();
    } catch (e) {
      setFormError(applyServerErrors(e, setError, { fields: ["title", "tags", "is_nsfw", "lot_id"], fieldMap: { file_id: "file" } }));
    }
  });

  const lotOptions = [
    { value: "", label: "Без привязки" },
    ...(myLots.data?.items ?? []).filter((l) => l.status !== "DRAFT").map((l) => ({ value: l.id, label: l.title })),
  ];
  // Работа уже привязана к лоту, которого нет в списке (список ещё грузится или лот старше 50 последних):
  // без своего варианта <select> показал бы «Без привязки», хотя при сохранении привязка останется.
  if (item?.lot_id && !lotOptions.some((o) => o.value === item.lot_id)) {
    lotOptions.push({ value: item.lot_id, label: myLots.isPending ? "Привязанный лот (загрузка…)" : "Привязанный лот" });
  }

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={item ? "Изменить работу" : "Добавить работу"}
      size="md"
      footer={
        <>
          <ModalClose asChild>
            <Button variant="secondary">Отмена</Button>
          </ModalClose>
          <Button type="submit" form="work-form" loading={isSubmitting} disabled={uploading}>
            {item ? "Сохранить" : "Добавить"}
          </Button>
        </>
      }
    >
      <form id="work-form" onSubmit={onSubmit} noValidate className="flex flex-col gap-4 pb-1">
        {!item && (
          <Controller
            control={control}
            name="file"
            render={({ field }) => (
              <FileUploader
                label="Изображение"
                hint="JPG, PNG или WebP до 20 МБ"
                purpose="PORTFOLIO"
                onBusyChange={setUploading}
                max={1}
                accept={IMAGE_ACCEPT}
                check={(f) => checkImage(f)}
                value={field.value}
                onChange={field.onChange}
                error={errors.file?.message}
              />
            )}
          />
        )}
        <Field label="Название работы" maxLength={100} error={errors.title?.message} {...register("title")} />
        <Field label="Теги" hint="Через запятую, до 10" placeholder="фэнтези, лес" error={errors.tags?.message} {...register("tags")} />
        <Controller
          control={control}
          name="is_nsfw"
          render={({ field }) => (
            <Checkbox
              label="NSFW"
              description="В профиле работа будет размыта до подтверждения возраста 18+."
              checked={field.value}
              onCheckedChange={(v) => field.onChange(v === true)}
            />
          )}
        />
        <Controller
          control={control}
          name="lot_id"
          render={({ field }) => <Select label="Привязка к лоту" options={lotOptions} {...field} />}
        />
        {formError && (
          <Notice role="alert" title="Работа не сохранена">
            {formError}
          </Notice>
        )}
      </form>
    </Modal>
  );
}

function DeleteWorkModal({ item, onClose }: { item: PortfolioItem | null; onClose: () => void }) {
  const { toast } = useToast();
  const invalidate = useInvalidatePortfolio();
  const remove = useMutation({
    mutationFn: (itemId: string) => unwrap(api.DELETE("/me/portfolio/{itemId}", { params: { path: { itemId } } })),
    onSuccess: async () => {
      toast({ title: "Работа удалена", tone: "success" });
      await invalidate();
      onClose();
    },
  });
  return (
    <ConfirmModal
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) {
          remove.reset();
          onClose();
        }
      }}
      title={item ? `Удалить работу «${item.title}»?` : ""}
      description="Работа пропадёт из портфолио и публичного профиля."
      confirmLabel="Удалить"
      loading={remove.isPending}
      error={remove.error?.message}
      onConfirm={() => item && remove.mutate(item.id)}
    />
  );
}
