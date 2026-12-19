// Общие состояния страниц заказа (checkout и /orders/:id): загрузка и «не найден». Чужой заказ сервер
// отдаёт как 404 (FR-ORD-09) — интерфейс не различает «нет такого» и «нет доступа».
import { Link } from "react-router";
import { routes } from "@/shared/config/routes";
import { Button, PageTitle, Skeleton } from "@/shared/ui";

export function OrderNotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <PageTitle>Заказ не найден</PageTitle>
      <p className="text-base text-text-muted">
        Заказ видят только Клиент и Автор. Проверьте ссылку или откройте список своих заказов.
      </p>
      <Button asChild>
        <Link to={routes.orders()}>Мои заказы</Link>
      </Button>
    </div>
  );
}

export function OrderSkeleton({ label = "Загрузка заказа" }: { label?: string }) {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label={label}>
      <Skeleton className="h-9 w-2/3 rounded-card" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-96 rounded-card" />
        <Skeleton className="h-72 rounded-card" />
      </div>
    </div>
  );
}
