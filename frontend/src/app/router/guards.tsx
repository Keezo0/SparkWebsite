// Защита маршрутов по ролям (FR-AUTH-05, SPEC 6.3). Это только удобство интерфейса —
// сервер сам проверяет права на каждом запросе.
import { Navigate, Outlet, useLocation } from "react-router";
import { useSession } from "@/entities/session";
import { ForbiddenPage } from "@/pages/system/ForbiddenPage";
import { routes } from "@/shared/config/routes";
import { Spinner } from "@/shared/ui";

function FullPageSpinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-primary" role="status">
      <Spinner size={28} />
      <span className="sr-only">Загрузка…</span>
    </div>
  );
}

/** Только для вошедших: гостя ведёт на /login?next=<текущий адрес>. */
export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "guest") {
    return <Navigate to={routes.login(location.pathname + location.search)} replace />;
  }
  return <Outlet />;
}

/** Только для гостей (вход, регистрация): вошедшего возвращает на ?next= или на главную. */
export function RequireGuest() {
  const { status } = useSession();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") {
    const next = new URLSearchParams(location.search).get("next");
    // Только внутренние пути — защита от открытого редиректа.
    const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : routes.catalog();
    return <Navigate to={safe} replace />;
  }
  return <Outlet />;
}

/** Только Модератору. */
export function RequireModerator() {
  const { status, user } = useSession();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "guest") return <Navigate to={routes.login(location.pathname + location.search)} replace />;
  if (!user?.is_moderator) return <ForbiddenPage />;
  return <Outlet />;
}
