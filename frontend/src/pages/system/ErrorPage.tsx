import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { routes } from "@/shared/config/routes";
import { Button, PageTitle } from "@/shared/ui";
import { NotFoundPage } from "./NotFoundPage";

/** Страница ошибки роутера: что случилось и что сделать, без извинений. */
export function ErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  if (import.meta.env.DEV) console.error(error);

  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center">
      <PageTitle>Страница не загрузилась</PageTitle>
      <p className="text-base text-text-muted">
        Произошла ошибка в интерфейсе. Обновите страницу — если не поможет, вернитесь в каталог и попробуйте снова.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => window.location.reload()}>Обновить страницу</Button>
        <Button asChild variant="secondary">
          <Link to={routes.catalog()}>В каталог</Link>
        </Button>
      </div>
    </div>
  );
}
