import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useState, type FormEvent } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { useSession } from "@/entities/session";
import { P } from "@/features/catalog-filters/catalogParams";
import { useUrlTextParam } from "@/features/catalog-filters/useUrlTextParam";
import { NotificationBell } from "@/features/notification-bell/NotificationBell";
import { useTheme } from "@/features/theme/ThemeProvider";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/cn";
import { Avatar, Button, MoonIcon, SearchIcon, SparkIcon, SunIcon } from "@/shared/ui";
import { MobileMenu } from "./MobileMenu";
import { mainNav } from "./navItems";

/** Шапка 64 px (DESIGN.md «Шапка»). Поиск всегда виден рядом с лого; на < lg ссылки уходят в бургер. */
export function Header() {
  const { user, status } = useSession();
  const nav = mainNav(user);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface">
      <div className="mx-auto flex h-header max-w-container items-center gap-3 px-(--page-padding) lg:gap-6">
        <Link to={routes.catalog()} className="flex shrink-0 items-center gap-2 rounded-button" aria-label="Spark — на главную">
          <SparkIcon size={22} className="text-accent" />
          {/* На узких экранах остаётся только значок — иначе поиску не хватает места. */}
          <span className="font-display text-[24px] leading-none text-text max-sm:hidden">Spark</span>
        </Link>

        <SearchForm className="min-w-0 flex-1 lg:max-w-110" />

        <nav aria-label="Основная навигация" className="hidden lg:block">
          <ul className="flex items-center gap-6">
            {nav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn("text-base font-medium text-text hover:text-primary", isActive && "font-semibold text-primary")
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {status === "authenticated" && user ? (
            <>
              <NotificationBell />
              <Button asChild className="max-sm:hidden">
                <Link to={routes.newLot()}>Выставить лот</Link>
              </Button>
              <UserMenu />
            </>
          ) : status === "guest" ? (
            <>
              <ThemeIconButton />
              <Button asChild variant="secondary" className="max-sm:hidden">
                <Link to={routes.login()}>Войти</Link>
              </Button>
              <Button asChild className="max-sm:hidden">
                <Link to={routes.register()}>Регистрация</Link>
              </Button>
            </>
          ) : null}

          <MobileMenu nav={nav} />
        </div>
      </div>
    </header>
  );
}

interface SearchFormProps {
  className?: string;
}

/**
 * Поиск-пилюля по названию лота и username Автора (FR-CAT-03). В каталоге поиск живой: ?q= меняется
 * через 300 мс после ввода. На других страницах Enter ведёт в каталог с ?q=.
 */
export function SearchForm(props: SearchFormProps) {
  const { pathname } = useLocation();
  return pathname === routes.catalog() ? <LiveSearch {...props} /> : <NavigateSearch {...props} />;
}

function LiveSearch({ className }: SearchFormProps) {
  const q = useUrlTextParam(P.q);
  return <SearchInput className={className} value={q.value} onChange={q.onChange} onSubmit={q.flush} />;
}

function NavigateSearch({ className }: SearchFormProps) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <SearchInput
      className={className}
      value={q}
      onChange={setQ}
      onSubmit={() => {
        const query = q.trim();
        navigate(query ? `${routes.catalog()}?${P.q}=${encodeURIComponent(query)}` : routes.catalog());
        setQ("");
      }}
    />
  );
}

function SearchInput({
  className,
  value,
  onChange,
  onSubmit,
}: SearchFormProps & { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const id = "header-search";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form role="search" onSubmit={submit} className={cn("relative flex", className)}>
      <label htmlFor={id} className="sr-only">
        Поиск по лотам и авторам
      </label>
      <SearchIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={100}
        placeholder="Поиск по лотам и авторам"
        className="h-10 w-full rounded-full bg-surface-muted pl-11 pr-4 text-base text-text placeholder:text-text-muted"
      />
    </form>
  );
}

function ThemeIconButton() {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
      className="inline-flex size-10 items-center justify-center rounded-full text-text hover:bg-surface-muted"
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

const menuItem =
  "flex h-9 cursor-pointer select-none items-center gap-2 rounded-input px-3 text-base text-text outline-none data-highlighted:bg-surface-muted";

/** Меню аватара: профиль, тема, выход (DESIGN.md). */
function UserMenu() {
  const { user, logout } = useSession();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  if (!user) return null;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`Меню пользователя ${user.username}`}
        className="rounded-full"
      >
        <Avatar src={user.avatar_url} name={user.display_name || user.username} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-55 rounded-card border border-border bg-surface p-1.5 shadow-popover"
        >
          <div className="px-3 py-2">
            <p className="text-base font-semibold text-text">{user.display_name || user.username}</p>
            <p className="text-caption text-text-muted">@{user.username}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={menuItem} onSelect={() => navigate(routes.artist(user.username))}>
            Мой публичный профиль
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItem} onSelect={() => navigate(routes.profile())}>
            Профиль и выплаты
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuItem}
            onSelect={(e) => {
              e.preventDefault(); // меню остаётся открытым — видно, что тема переключилась
              toggle();
            }}
          >
            {theme === "dark" ? <SunIcon size={18} /> : <MoonIcon size={18} />}
            {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item
            className={menuItem}
            onSelect={async () => {
              await logout();
              navigate(routes.catalog());
            }}
          >
            Выйти
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
