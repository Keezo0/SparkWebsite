import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { Link, NavLink } from "react-router";
import { useSession } from "@/entities/session";
import { useTheme } from "@/features/theme/ThemeProvider";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import { Button, CloseIcon, MenuIcon } from "@/shared/ui";
import type { NavItem } from "./navItems";

/** Бургер-меню для экранов < lg: навигация, «Выставить лот», вход, тема. */
export function MobileMenu({ nav }: { nav: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const { status } = useSession();
  const { theme, toggle } = useTheme();
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Открыть меню"
        className="inline-flex size-10 items-center justify-center rounded-full text-text hover:bg-surface-muted lg:hidden"
      >
        <MenuIcon />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-text/40 lg:hidden" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-[min(320px,100vw)] flex-col gap-6 border-l border-border bg-surface p-6 shadow-popover lg:hidden">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-display-sm font-semibold text-text">Меню</Dialog.Title>
            <Dialog.Description className="sr-only">Навигация по сайту</Dialog.Description>
            <Dialog.Close aria-label="Закрыть меню" className="rounded-button p-2 text-text-muted hover:bg-surface-muted">
              <CloseIcon />
            </Dialog.Close>
          </div>
          <nav aria-label="Основная навигация">
            <ul className="flex flex-col gap-1">
              {nav.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={close}
                    className={({ isActive }) =>
                      cn("flex h-10 items-center rounded-button px-3 text-base text-text", isActive ? "bg-surface-muted font-semibold" : "hover:bg-surface-muted")
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto flex flex-col gap-3">
            {status === "authenticated" && (
              <Button asChild fullWidth>
                <Link to={routes.newLot()} onClick={close}>
                  Выставить лот
                </Link>
              </Button>
            )}
            {status === "guest" && (
              <>
                <Button asChild fullWidth>
                  <Link to={routes.register()} onClick={close}>
                    Регистрация
                  </Link>
                </Button>
                <Button asChild variant="secondary" fullWidth>
                  <Link to={routes.login()} onClick={close}>
                    Войти
                  </Link>
                </Button>
              </>
            )}
            <Button variant="ghost" fullWidth onClick={toggle}>
              {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
