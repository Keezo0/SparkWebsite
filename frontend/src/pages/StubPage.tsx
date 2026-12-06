import { Link } from "react-router";
import { routes } from "@/shared/config/routes";
import { Button, EmptyState, PageTitle } from "@/shared/ui";

/** Заглушка экрана, который делается на следующем этапе плана. */
export function StubPage({ title, stage, screen, requirements }: { title: string; stage: string; screen: string; requirements: string }) {
  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{title}</PageTitle>
      <EmptyState
        title="Экран в разработке"
        description={`Появится на этапе ${stage}: макет ${screen}, требования ${requirements}.`}
        action={
          <Button asChild variant="secondary">
            <Link to={routes.catalog()}>В каталог</Link>
          </Button>
        }
      />
    </div>
  );
}
