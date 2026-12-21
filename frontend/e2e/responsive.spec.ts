// Адаптив от 360 px (AGENTS.md, PLAN.md Ф7): на каждом экране нет горизонтальной прокрутки, а заголовок
// страницы виден. Проект mobile-360 из playwright.config.ts запускает этот файл на ширине 360 px,
// проект desktop — на обычном экране.
import { expect, test, type Page } from "@playwright/test";
import { demoLogin, LOT_YCH, openLogin } from "./helpers";

const ORDER_1042 = "66666666-6666-4666-8666-000000001042"; // YCH в работе, Клиент user42
const ORDER_1050 = "66666666-6666-4666-8666-000000001050"; // YCH ждёт оплаты

type Role = "Клиент" | "Автор" | "Модератор";
const screens: { path: string; role?: Role; heading: string | RegExp }[] = [
  { path: "/", heading: "Каталог лотов" },
  { path: `/lot/${LOT_YCH}`, heading: "YCH: котик в шляпе" },
  { path: "/artist/author", heading: "Имя автора" },
  { path: "/login", heading: "Вход" },
  { path: "/register", heading: "Регистрация" },
  { path: `/checkout/${ORDER_1050}`, role: "Клиент", heading: "Вы выиграли лот — оформите заказ" },
  { path: "/orders", role: "Клиент", heading: "Мои заказы" },
  { path: `/orders/${ORDER_1042}`, role: "Клиент", heading: "Заказ #1042 · «YCH: котик в шляпе»" },
  { path: "/notifications", role: "Клиент", heading: "Уведомления" },
  { path: "/dashboard/profile", role: "Клиент", heading: "Профиль" },
  { path: "/dashboard/lots", role: "Автор", heading: "Мои лоты" },
  { path: "/dashboard/lots/new", role: "Автор", heading: "Новый лот" },
  { path: "/dashboard/portfolio", role: "Автор", heading: "Портфолио" },
  { path: "/dashboard/tos", role: "Автор", heading: /Условия \(ToS\)/ },
  { path: "/moderation", role: "Модератор", heading: "Модерация" },
  { path: "/moderation?tab=disputes", role: "Модератор", heading: "Модерация" },
];

async function open(page: Page, path: string, role?: Role) {
  if (!role) {
    await page.goto(path);
    return;
  }
  await openLogin(page, path);
  await demoLogin(page, role);
}

for (const s of screens) {
  test(`${s.path}${s.role ? ` (${s.role})` : ""}: без горизонтальной прокрутки`, async ({ page }) => {
    await open(page, s.path, s.role);
    await expect(page.getByRole("heading", { level: 1, name: s.heading }).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      // Внутри полосы с собственной прокруткой (вкладки кабинета) элементы уходят за край намеренно —
      // проверяется сама полоса.
      const insideScroller = (el: HTMLElement) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflowX !== "visible") return true;
        }
        return false;
      };
      // Какие элементы вылезают за край — чтобы сразу было видно, что чинить.
      const offenders = [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.right > width + 1 && getComputedStyle(el).position !== "fixed" && !insideScroller(el);
        })
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(el.getBoundingClientRect().right)}px`);
      return { scroll: document.documentElement.scrollWidth, width, offenders };
    });
    expect(overflow.offenders, `элементы шире экрана ${overflow.width}px`).toEqual([]);
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
  });
}

test("клавиатура: ссылка «Перейти к содержимому» появляется по Tab и ведёт к основному контенту", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Перейти к содержимому" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  // Фокус виден: у сфокусированного элемента есть обводка (DESIGN.md — видимый фокус).
  const outline = await skip.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});
