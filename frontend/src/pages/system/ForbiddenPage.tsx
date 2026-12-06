import { Link } from "react-router";
import { routes } from "@/shared/config/routes";
import { Button, PageTitle } from "@/shared/ui";

export function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <PageTitle>Раздел только для Модераторов</PageTitle>
      <p className="text-base text-text-muted">
        У вашего аккаунта нет роли Модератора. Если она нужна, обратитесь к администратору платформы.
      </p>
      <Button asChild variant="secondary">
        <Link to={routes.catalog()}>В каталог</Link>
      </Button>
    </div>
  );
}
