import { Link } from "react-router";
import { routes } from "@/shared/config/routes";
import { Button, PageTitle } from "@/shared/ui";

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <p className="tabular text-display-lg font-bold text-accent">404</p>
      <PageTitle>Страница не найдена</PageTitle>
      <p className="text-base text-text-muted">
        Возможно, ссылка устарела или лот снят с торгов. Проверьте адрес или вернитесь в каталог.
      </p>
      <Button asChild>
        <Link to={routes.catalog()}>В каталог</Link>
      </Button>
    </div>
  );
}
