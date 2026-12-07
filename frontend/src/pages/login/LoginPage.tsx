// Вход (экран 04_login, FR-AUTH-02). После входа RequireGuest сам вернёт на ?next= или в каталог.
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation } from "react-router";
import { z } from "zod";
import { emailSchema, useSession } from "@/entities/session";
import { isApiError } from "@/shared/api/errors";
import { routes } from "@/shared/config/routes";
import { Button, Field, Notice } from "@/shared/ui";
import { AuthCard } from "../auth/AuthCard";

const mocksEnabled = import.meta.env.DEV && import.meta.env.VITE_API_MOCKS !== "false";

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Введите пароль"),
});
type Values = z.infer<typeof schema>;

export function LoginPage() {
  const { login } = useSession();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      await login(email, password);
    } catch (e) {
      // INVALID_CREDENTIALS, RATE_LIMITED и прочее — сообщение сервера можно показать как есть.
      setFormError(isApiError(e) ? e.message : "Не удалось войти. Проверьте соединение и попробуйте ещё раз.");
    }
  });

  return (
    <AuthCard
      title="Вход"
      footer={
        <>
          Нет аккаунта?{" "}
          <Link to={routes.register() + location.search} className="font-medium text-primary hover:underline">
            Зарегистрироваться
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
          label="Пароль"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          error={errors.password?.message}
          {...register("password")}
        />
        {formError && (
          <Notice role="alert" title="Не удалось войти">
            {formError}
          </Notice>
        )}
        <Button type="submit" fullWidth loading={isSubmitting}>
          Войти
        </Button>
      </form>

      {mocksEnabled && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="text-caption text-text-muted">Демо-вход на моках (пароль у всех — password):</p>
          <div className="flex flex-wrap gap-2">
            {[
              ["user@spark.test", "Клиент"],
              ["author@spark.test", "Автор"],
              ["mod@spark.test", "Модератор"],
            ].map(([email, role]) => (
              <Button
                key={email}
                size="sm"
                variant="secondary"
                onClick={() => {
                  setValue("email", email!);
                  setValue("password", "password");
                  void onSubmit();
                }}
              >
                {role}
              </Button>
            ))}
          </div>
        </div>
      )}
    </AuthCard>
  );
}
