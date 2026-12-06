import type { Me } from "@/shared/api/types";
import { routes } from "@/shared/config/routes";

export interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

/** Ссылки шапки: «Каталог / Мои заказы / Мои лоты / Модерация» (последняя — только Модератору). */
export function mainNav(user: Me | null): NavItem[] {
  const items: NavItem[] = [{ to: routes.catalog(), label: "Каталог", end: true }];
  if (user) {
    items.push({ to: routes.orders(), label: "Мои заказы" }, { to: routes.myLots(), label: "Мои лоты" });
    if (user.is_moderator) items.push({ to: routes.moderation(), label: "Модерация" });
  }
  return items;
}

/** Меню кабинета (экраны 09–13). */
export const dashboardNav: NavItem[] = [
  { to: routes.myLots(), label: "Мои лоты", end: true },
  { to: routes.newLot(), label: "Создать лот" },
  { to: routes.profile(), label: "Профиль и выплаты" },
  { to: routes.portfolio(), label: "Портфолио" },
  { to: routes.tos(), label: "Условия (ToS)" },
];
