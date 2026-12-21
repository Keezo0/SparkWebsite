// Условия (ToS) — экран 13_tos, FR-PROF-04: срок выполнения (до 90 дней), правок на этап (по умолчанию 3),
// права на работу и текст до 5000 символов. Каждое сохранение создаёт новую версию; прежние не меняются,
// а уже выигранные заказы работают по своей версии (FR-ORD-01).
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { artistKeys } from "@/entities/artist";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import type { TosRights, TosVersion } from "@/shared/api/types";
import { TOS_RIGHTS_LABEL } from "@/shared/config/labels";
import { applyServerErrors } from "@/shared/lib/forms";
import { formatDate, plural } from "@/shared/lib/format";
import {
  Button,
  ErrorState,
  Field,
  Notice,
  PageTitle,
  Panel,
  Select,
  Skeleton,
  Table,
  Textarea,
  useToast,
  type Column,
} from "@/shared/ui";

const myTosKey = ["my-tos"] as const;

const intIn = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .min(1, message)
    .refine((s) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max, message);

const schema = z.object({
  turnaround_days: intIn(1, 90, "Целое число дней от 1 до 90"),
  revisions_per_stage: intIn(0, 20, "Целое число от 0 до 20"),
  rights: z.enum(["PERSONAL", "COMMERCIAL"]),
  text: z.string().trim().min(1, "Опишите условия: что рисуете и не рисуете, порядок работы").max(5000, "Не больше 5000 символов"),
});
type Values = z.infer<typeof schema>;

const RIGHTS: TosRights[] = ["PERSONAL", "COMMERCIAL"];

export function TosPage() {
  const query = useQuery({ queryKey: myTosKey, queryFn: () => unwrap(api.GET("/me/tos")) });

  if (query.isPending) {
    return (
      <div className="flex max-w-190 flex-col gap-6" role="status" aria-label="Загрузка условий">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-120 rounded-panel" />
      </div>
    );
  }
  if (query.isError && query.data === undefined) {
    return (
      <ErrorState
        title="Условия не загрузились"
        description={query.error.message}
        action={<Button onClick={() => query.refetch()}>Повторить</Button>}
      />
    );
  }

  const versions = query.data;
  const current = versions[0] ?? null;
  return (
    <div className="flex max-w-190 flex-col gap-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <PageTitle>Условия (ToS)</PageTitle>
        <span className="text-lg text-text-muted">{current ? `текущая версия ${current.version}` : "ещё не заполнены"}</span>
      </div>
      {!current && (
        <Notice title="Без ToS лот не отправить на модерацию">
          Клиенты принимают ваши условия перед первой ставкой — заполните их один раз, дальше меняйте по мере надобности.
        </Notice>
      )}
      {/* key: после сохранения форма начинает с новой текущей версии. */}
      <TosForm key={current?.id ?? "new"} current={current} />
      <TosHistory versions={versions} />
    </div>
  );
}

function TosForm({ current }: { current: TosVersion | null }) {
  const { refreshUser, user } = useSession();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const nextVersion = (current?.version ?? 0) + 1;

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      turnaround_days: current ? String(current.turnaround_days) : "",
      revisions_per_stage: String(current?.revisions_per_stage ?? 3),
      rights: current?.rights ?? "PERSONAL",
      text: current?.text ?? "",
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const saved = await unwrap(
        api.POST("/me/tos", {
          body: {
            turnaround_days: Number(v.turnaround_days),
            revisions_per_stage: Number(v.revisions_per_stage),
            rights: v.rights,
            text: v.text,
          },
        }),
      );
      toast({ title: `Сохранена версия ${saved.version}`, tone: "success" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: myTosKey }),
        user ? queryClient.invalidateQueries({ queryKey: artistKeys.tos(user.username) }) : null,
        refreshUser(), // has_tos открывает отправку лотов на модерацию (FR-AUTH-03)
      ]);
    } catch (e) {
      setFormError(applyServerErrors(e, setError, { fields: ["turnaround_days", "revisions_per_stage", "rights", "text"] }));
    }
  });

  return (
    <Panel>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label="Условия">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Срок выполнения, дней"
            hint="Не больше 90"
            inputMode="numeric"
            placeholder="30"
            error={errors.turnaround_days?.message}
            {...register("turnaround_days")}
          />
          <Field
            label="Правок на этап"
            inputMode="numeric"
            placeholder="3"
            error={errors.revisions_per_stage?.message}
            {...register("revisions_per_stage")}
          />
          <Controller
            control={control}
            name="rights"
            render={({ field }) => (
              <Select
                label="Права на работу"
                options={RIGHTS.map((r) => ({ value: r, label: TOS_RIGHTS_LABEL[r] }))}
                {...field}
              />
            )}
          />
        </div>
        <Controller
          control={control}
          name="text"
          render={({ field }) => (
            <Textarea
              label="Текст условий"
              placeholder="Что рисую и не рисую, порядок работы, правила использования"
              maxLength={5000}
              showCount
              rows={10}
              error={errors.text?.message}
              {...field}
            />
          )}
        />
        <p className="text-sm text-text-muted">
          Сохранение создаёт новую версию. Заказы, уже выигранные по старой версии, работают по своим условиям.
        </p>
        {formError && (
          <Notice role="alert" title="Условия не сохранены">
            {formError}
          </Notice>
        )}
        <div>
          <Button
            type="submit"
            loading={isSubmitting}
            disabled={!isDirty}
            disabledReason={current && !isDirty ? "Измените условия, чтобы сохранить новую версию" : undefined}
          >
            Сохранить как версию {nextVersion}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function TosHistory({ versions }: { versions: TosVersion[] }) {
  if (versions.length === 0) return null;
  const columns: Column<TosVersion>[] = [
    {
      key: "version",
      header: "Версия",
      cell: (v) => (v === versions[0] ? `${v.version} (текущая)` : v.version),
    },
    {
      key: "days",
      header: "Срок",
      className: "tabular",
      cell: (v) => `${v.turnaround_days} ${plural(v.turnaround_days, ["день", "дня", "дней"])}`,
    },
    { key: "revisions", header: "Правок", className: "tabular", cell: (v) => v.revisions_per_stage },
    { key: "rights", header: "Права", cell: (v) => TOS_RIGHTS_LABEL[v.rights] },
    { key: "created", header: "Создана", className: "tabular", cell: (v) => formatDate(v.created_at) },
  ];
  return (
    <section aria-labelledby="tos-history" className="flex flex-col gap-3">
      <h2 id="tos-history" className="text-xl font-semibold text-text">
        История версий
      </h2>
      <Table caption="История версий ToS" columns={columns} rows={versions} rowKey={(v) => v.id} />
    </section>
  );
}
