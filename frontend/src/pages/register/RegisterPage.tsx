// Регистрация (экран 05_register, FR-AUTH-01). Сервер сразу выдаёт токены и отправляет письмо
// подтверждения (FR-NOT-06); RequireGuest после входа уводит на ?next= или в каталог.
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useLocation } from "react-router";
import { z } from "zod";
import { emailSchema, passwordSchema, useSession, usernameSchema } from "@/entities/session";
import { routes } from "@/shared/config/routes";
import { applyServerErrors } from "@/shared/lib/forms";
import { Button, Checkbox, Field, Notice, useToast } from "@/shared/ui";
import { AuthCard } from "../auth/AuthCard";

const schema = z
  .object({
    email: emailSchema,
    username: usernameSchema,
    password: passwordSchema,
    passwordRepeat: z.string().min(1, "Повторите пароль"),
    rules: z.boolean().refine((v) => v, "Примите правила платформы, чтобы создать аккаунт"),
  })
  .refine((v) => v.password === v.passwordRepeat, { path: ["passwordRepeat"], message: "Пароли не совпадают" });
type Values = z.infer<typeof schema>;

export function RegisterPage() {
  const { register: signUp } = useSession();
  const { toast } = useToast();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", username: "", password: "", passwordRepeat: "", rules: false },
  });

  const onSubmit = handleSubmit(async ({ email, username, password }) => {
    setFormError(null);
    try {
      const user = await signUp({ email, username, password });
      toast({
        title: "Аккаунт создан",
        description: `Мы отправили письмо на ${user.email} — перейдите по ссылке, чтобы подтвердить адрес.`,
        tone: "success",
      });
    } catch (e) {
      setFormError(
        applyServerErrors(e, setError, {
          fields: ["email", "username", "password"],
          codeToField: { EMAIL_TAKEN: "email", USERNAME_TAKEN: "username" },
        }),
      );
    }
  });

  return (
    <AuthCard
      title="Регистрация"
      footer={
        <>
          Уже есть аккаунт?{" "}
          <Link to={routes.login() + location.search} className="font-medium text-primary hover:underline">
            Войти
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@mail.ru"
          error={errors.email?.message}
          {...register("email")}
        />
        <Field
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="3–30 символов: a–z, 0–9, _"
          error={errors.username?.message}
          {...register("username")}
        />
        <Field
          label="Пароль"
          type="password"
          autoComplete="new-password"
          placeholder="не менее 8 символов"
          error={errors.password?.message}
          {...register("password")}
        />
        <Field
          label="Повторите пароль"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          error={errors.passwordRepeat?.message}
          {...register("passwordRepeat")}
        />
        <Controller
          control={control}
          name="rules"
          render={({ field, fieldState }) => (
            <div className="flex flex-col gap-1">
              <Checkbox
                ref={field.ref}
                label="Принимаю правила платформы"
                checked={field.value}
                onCheckedChange={(v) => field.onChange(v === true)}
                onBlur={field.onBlur}
                aria-invalid={fieldState.error ? true : undefined}
              />
              {fieldState.error && (
                <p role="alert" className="text-caption text-danger">
                  {fieldState.error.message}
                </p>
              )}
            </div>
          )}
        />
        {formError && (
          <Notice role="alert" title="Не удалось создать аккаунт">
            {formError}
          </Notice>
        )}
        <Button type="submit" fullWidth loading={isSubmitting}>
          Создать аккаунт
        </Button>
      </form>
    </AuthCard>
  );
}
