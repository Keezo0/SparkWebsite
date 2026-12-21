// Общие шаги сквозных тестов. Моки MSW живут в памяти страницы: полная перезагрузка сбрасывает базу,
// поэтому внутри одного сценария переходим только по ссылкам и кнопкам приложения, без page.goto.
import { expect, type Page } from "@playwright/test";

export const LOT_YCH = "44444444-4444-4444-8444-000000000001"; // «YCH: котик в шляпе», Автор — author, ToS v3

/** PNG 1×1 — достаточно, чтобы загрузчик и превью работали как с настоящим файлом. */
export const png = (name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  ),
});

type Role = "Клиент" | "Автор" | "Модератор";
const usernames: Record<Role, string> = { Клиент: "user42", Автор: "author", Модератор: "moderator" };

/** Открыть приложение на странице входа (с возвратом на `next`) и выключить «Миру», перебивающую ставки. */
export async function openLogin(page: Page, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.waitForFunction(() => window.__sparkMocks !== undefined);
  await page.evaluate(() => window.__sparkMocks!.setSimulations(false));
}

/** Демо-вход на странице /login. */
export async function demoLogin(page: Page, role: Role) {
  await page.getByRole("button", { name: role, exact: true }).click();
  await expect(page.getByRole("button", { name: `Меню пользователя ${usernames[role]}` })).toBeVisible();
}

/** Выйти и войти под другой ролью — без перезагрузки страницы. */
export async function switchUser(page: Page, from: Role, to: Role) {
  await page.getByRole("button", { name: `Меню пользователя ${usernames[from]}` }).click();
  await page.getByRole("menuitem", { name: "Выйти" }).click();
  await page.getByRole("link", { name: "Войти" }).first().click();
  await demoLogin(page, to);
}

/** Открыть уведомление из колокольчика — так участник заказа узнаёт о новом событии. */
export async function openNotification(page: Page, title: string) {
  await page.getByRole("button", { name: /^Уведомления/ }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${title}`) }).first().click();
}

export async function expectToast(page: Page, text: string) {
  await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
}
