// Подтверждение email по ссылке из письма: /verify-email?token=… (FR-NOT-06, POST /auth/verify-email).
// Запрос — через useQuery, а не эффект: StrictMode не отправит одноразовый токен дважды.
import { useQuery } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useSession } from "@/entities/session";
import { api, unwrap } from "@/shared/api/client";
import { routes } from "@/shared/config/routes";
import { Button, PageTitle, Spinner } from "@/shared/ui";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const { refreshUser } = useSession();

  const query = useQuery({
    queryKey: ["verify-email", token],
    queryFn: async () => {
      await unwrap(api.POST("/auth/verify-email", { body: { token } }));
      return true;
    },
    enabled: token !== "",
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  // Флаг email_verified в профиле — чтобы пропало напоминание в шапке.
  useEffect(() => {
    if (query.isSuccess) void refreshUser();
  }, [query.isSuccess, refreshUser]);

  const toCatalog = (
    <Button asChild variant={query.isSuccess ? "primary" : "secondary"}>
      <Link to={routes.catalog()}>В каталог</Link>
    </Button>
  );

  if (!token) {
    return (
      <Result title="Ссылка неполная" action={toCatalog}>
        В адресе нет кода подтверждения. Откройте ссылку из письма целиком — скопируйте её, если почтовый клиент
        обрезал адрес.
      </Result>
    );
  }
  if (query.isPending) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-primary" role="status">
        <Spinner size={28} />
        <p className="text-base text-text-muted">Подтверждаем адрес…</p>
      </div>
    );
  }
  if (query.isError) {
    return (
      <Result title="Адрес не подтверждён" action={toCatalog} alert>
        {query.error.message}
      </Result>
    );
  }
  return (
    <Result title="Адрес подтверждён" action={toCatalog}>
      Теперь важные уведомления — ставки, оплата, этапы заказа — будут приходить и на почту. Отключить письма можно в
      профиле.
    </Result>
  );
}

function Result({ title, children, action, alert }: { title: string; children: ReactNode; action: ReactNode; alert?: boolean }) {
  return (
    <div role={alert ? "alert" : undefined} className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <PageTitle>{title}</PageTitle>
      <p className="text-base text-text-muted">{children}</p>
      {action}
    </div>
  );
}
