// Профиль и выплаты (экран 11_profile): FR-PROF-01 (профиль), FR-PAY-05 (способ выплат),
// FR-NOT-05 (дублирование уведомлений на почту). Аватар и баннер сохраняются сразу после загрузки,
// остальные поля — кнопкой «Сохранить».
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { bioSchema, displayNameSchema, useSession, usernameSchema } from "@/entities/session";
import { PayoutCardWidget } from "@/features/payout/PayoutCardWidget";
import { api, unwrap } from "@/shared/api/client";
import { checkImage, IMAGE_ACCEPT, uploadFile } from "@/shared/api/files";
import type { AvailabilityStatus, Me, UpdateMeRequest } from "@/shared/api/types";
import { AVAILABILITY_LABEL } from "@/shared/config/labels";
import { applyServerErrors } from "@/shared/lib/forms";
import {
  Avatar,
  Button,
  Checkbox,
  Field,
  Notice,
  PageTitle,
  SegmentedControl,
  Textarea,
  useToast,
} from "@/shared/ui";

const WALLET_RE = /^41001[0-9]{6,15}$/;
const AVAILABILITY: AvailabilityStatus[] = ["OPEN", "WAITLIST", "CLOSED"];

export function ProfilePage() {
  const { user } = useSession();
  if (!user) return null; // маршрут под RequireAuth
  return (
    <div className="flex max-w-190 flex-col gap-6">
      <PageTitle>Профиль</PageTitle>
      <ProfileImages user={user} />
      <ProfileForm key={user.id} user={user} />
    </div>
  );
}

const patchMe = (body: UpdateMeRequest) => unwrap(api.PATCH("/me", { body }));

// ---------------------------------------------------------------- аватар и баннер

function ProfileImages({ user }: { user: Me }) {
  const { setUser } = useSession();
  const { toast } = useToast();
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: async ({ file, kind }: { file: File; kind: "AVATAR" | "BANNER" }) => {
      const ref = await uploadFile(file, kind);
      return patchMe(kind === "AVATAR" ? { avatar_file_id: ref.id } : { banner_file_id: ref.id });
    },
    onSuccess: (me, { kind }) => {
      setUser(me);
      toast({ title: kind === "AVATAR" ? "Аватар обновлён" : "Баннер обновлён", tone: "success" });
    },
    onError: (e) => toast({ title: "Файл не загрузился", description: e.message, tone: "error" }),
  });

  const pick = (kind: "AVATAR" | "BANNER") => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // тот же файл можно выбрать повторно
    if (!file) return;
    const problem = checkImage(file);
    if (problem) {
      toast({ title: "Файл не подходит", description: problem, tone: "error" });
      return;
    }
    upload.mutate({ file, kind });
  };
  const busy = (kind: "AVATAR" | "BANNER") => upload.isPending && upload.variables?.kind === kind;

  return (
    <section aria-label="Аватар и баннер" className="flex flex-col gap-4">
      <div className="flex items-center gap-5">
        <Avatar src={user.avatar_url} name={user.display_name || user.username} size={80} className="border-4 border-surface" />
        <Button variant="secondary" loading={busy("AVATAR")} onClick={() => avatarInput.current?.click()}>
          Загрузить аватар
        </Button>
        <input ref={avatarInput} type="file" accept={IMAGE_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick("AVATAR")} />
      </div>

      <div className="relative flex h-35 items-center justify-center overflow-hidden rounded-card bg-placeholder">
        {user.banner_url ? (
          <img src={user.banner_url} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="text-sm text-text-muted">Баннер профиля</span>
        )}
        <Button
          variant="secondary"
          size="sm"
          className="absolute bottom-3 right-3"
          loading={busy("BANNER")}
          onClick={() => bannerInput.current?.click()}
        >
          {user.banner_url ? "Заменить баннер" : "Загрузить баннер"}
        </Button>
        <input ref={bannerInput} type="file" accept={IMAGE_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick("BANNER")} />
      </div>
      <p className="text-caption text-text-muted">JPG, PNG или WebP до 20 МБ.</p>
    </section>
  );
}

// ---------------------------------------------------------------- форма

function ProfileForm({ user }: { user: Me }) {
  const { setUser } = useSession();
  const { toast } = useToast();
  const [cardSynonym, setCardSynonym] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z
        .object({
          display_name: displayNameSchema,
          username: usernameSchema,
          bio: bioSchema,
          availability: z.enum(["OPEN", "WAITLIST", "CLOSED"]),
          email_notifications: z.boolean(),
          useWallet: z.boolean(),
          wallet: z.string(),
        })
        .superRefine((v, ctx) => {
          if (!v.useWallet) return;
          const wallet = v.wallet.replace(/\s/g, "");
          // Пустое поле допустимо, только если кошелёк уже привязан и его не меняют.
          if (!wallet && user.payout_method !== "YOOMONEY") {
            ctx.addIssue({ code: "custom", path: ["wallet"], message: "Введите номер кошелька ЮMoney" });
          } else if (wallet && !WALLET_RE.test(wallet)) {
            ctx.addIssue({ code: "custom", path: ["wallet"], message: "Номер начинается с 41001 и содержит 11–20 цифр" });
          }
        }),
    [user.payout_method],
  );
  type Values = z.infer<typeof schema>;

  const defaults = (u: Me): Values => ({
    display_name: u.display_name,
    username: u.username,
    bio: u.bio,
    availability: u.availability,
    email_notifications: u.email_notifications,
    useWallet: u.payout_method === "YOOMONEY",
    wallet: "",
  });

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults(user) });
  const useWallet = useWatch({ control, name: "useWallet" });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const body: UpdateMeRequest = {
      display_name: v.display_name,
      username: v.username,
      bio: v.bio,
      availability: v.availability,
      email_notifications: v.email_notifications,
    };
    const wallet = v.wallet.replace(/\s/g, "");
    if (v.useWallet && wallet) body.payout = { method: "YOOMONEY", yoomoney_wallet: wallet };
    else if (!v.useWallet && cardSynonym) body.payout = { method: "CARD", card_synonym: cardSynonym };

    try {
      const me = await patchMe(body);
      setUser(me);
      reset(defaults(me));
      setCardSynonym(null);
      toast({ title: "Профиль сохранён", tone: "success" });
    } catch (e) {
      setFormError(
        applyServerErrors(e, setError, {
          fields: ["display_name", "username", "bio", "availability", "email_notifications"],
          codeToField: { USERNAME_TAKEN: "username" },
          fieldMap: { "payout.yoomoney_wallet": "wallet" },
        }),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field label="Отображаемое имя" placeholder="Имя автора" autoComplete="nickname" error={errors.display_name?.message} {...register("display_name")} />
      <Field
        label="Username"
        placeholder="username"
        autoCapitalize="none"
        spellCheck={false}
        hint="Адрес публичного профиля: /artist/username"
        error={errors.username?.message}
        {...register("username")}
      />
      <Controller
        control={control}
        name="bio"
        render={({ field }) => (
          <Textarea
            label="О себе"
            placeholder="Коротко о себе"
            maxLength={500}
            showCount
            error={errors.bio?.message}
            {...field}
          />
        )}
      />
      <Controller
        control={control}
        name="availability"
        render={({ field }) => (
          <SegmentedControl
            label="Приём заказов"
            value={field.value}
            onValueChange={field.onChange}
            options={AVAILABILITY.map((a) => ({ value: a, label: AVAILABILITY_LABEL[a] }))}
          />
        )}
      />

      <section aria-labelledby="notifications-heading" className="mt-4 flex flex-col gap-3">
        <h2 id="notifications-heading" className="text-xl font-semibold text-text">
          Уведомления на почту
        </h2>
        <Controller
          control={control}
          name="email_notifications"
          render={({ field }) => (
            <Checkbox
              label="Дублировать важные уведомления на почту"
              description="Письма об оплате, возврате и выплате приходят всегда — их отключить нельзя."
              checked={field.value}
              onCheckedChange={(v) => field.onChange(v === true)}
            />
          )}
        />
      </section>

      <section aria-labelledby="payout-heading" className="mt-4 flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="payout-heading" className="text-xl font-semibold text-text">
            Способ выплат
          </h2>
          <p className="text-base text-text-muted">
            Нужен, чтобы отправлять лоты на модерацию. Платформа хранит только токен карты от ЮKassa.
          </p>
        </div>
        {user.payout_method ? (
          <Notice tone="info">
            Сейчас выплаты приходят {user.payout_method === "CARD" ? "на карту" : "на кошелёк ЮMoney"}{" "}
            <span className="tabular font-medium">{user.payout_display}</span>. Чтобы сменить способ, привяжите новый и
            сохраните профиль.
          </Notice>
        ) : (
          <Notice title="Способ выплат не привязан">Без него лот нельзя отправить на модерацию.</Notice>
        )}
        <PayoutCardWidget onSynonym={setCardSynonym} pending={cardSynonym !== null && !useWallet} disabled={useWallet} />
        <Controller
          control={control}
          name="useWallet"
          render={({ field }) => (
            <Checkbox label="Или кошелёк ЮMoney" checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
          )}
        />
        {useWallet && (
          <Field
            label="Номер кошелька ЮMoney"
            placeholder="4100 …"
            inputMode="numeric"
            autoComplete="off"
            hint={user.payout_method === "YOOMONEY" ? "Оставьте пустым, чтобы не менять текущий кошелёк" : undefined}
            error={errors.wallet?.message}
            {...register("wallet")}
          />
        )}
      </section>

      {formError && (
        <Notice role="alert" title="Профиль не сохранён">
          {formError}
        </Notice>
      )}
      <div>
        <Button type="submit" loading={isSubmitting}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}
