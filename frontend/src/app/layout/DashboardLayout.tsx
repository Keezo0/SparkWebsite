import { NavLink, Outlet } from "react-router";
import { cn } from "@/shared/lib/cn";
import { dashboardNav } from "./navItems";

/**
 * Кабинет /dashboard (экраны 09–13): слева меню 220 px, справа контент.
 * На мобильном меню — горизонтальная прокручиваемая полоса над контентом.
 */
export function DashboardLayout() {
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
      <nav aria-label="Меню кабинета" className="lg:sticky lg:top-24 lg:w-55 lg:shrink-0">
        <ul className="-mx-(--page-padding) flex gap-2 overflow-x-auto px-(--page-padding) lg:mx-0 lg:flex-col lg:gap-1 lg:rounded-panel lg:border lg:border-border lg:bg-surface lg:p-2">
          {dashboardNav.map((item) => (
            <li key={item.to} className="shrink-0">
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex h-10 items-center whitespace-nowrap rounded-button px-3 text-base text-text",
                    "border border-border bg-surface lg:border-0 lg:bg-transparent",
                    isActive ? "bg-surface-muted font-semibold lg:bg-surface-muted" : "hover:bg-surface-muted",
                  )
                }
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
