// Сквозной сценарий (PLAN.md, Ф7): ставка → победа → бриф → оплата → утверждение этапов → отзыв.
// Две роли в одной вкладке: Клиент user42 и Автор author переключаются через «Выйти» и демо-вход.
import { expect, test } from "@playwright/test";
import { demoLogin, expectToast, LOT_YCH, openLogin, openNotification, png, switchUser } from "./helpers";

test("Клиент выигрывает YCH, Автор сдаёт этапы, Клиент утверждает и оставляет отзыв", async ({ page }) => {
  // --- Ставка (FR-AUC-01, FR-PROF-05)
  await openLogin(page, `/lot/${LOT_YCH}`);
  await demoLogin(page, "Клиент");
  await expect(page.getByRole("heading", { level: 1, name: "YCH: котик в шляпе" })).toBeVisible();
  const bid = page.getByRole("form", { name: "Ставка" });
  await bid.getByRole("checkbox", { name: "Принимаю ToS автора (версия 3)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Принимаю условия" }).click();
  await expect(bid.getByRole("checkbox", { name: "ToS автора принята (версия 3)" })).toBeChecked();
  await bid.getByLabel("Ваша ставка").fill("1300");
  await bid.getByRole("button", { name: "Сделать ставку" }).click();
  await expectToast(page, "Ставка принята");

  // --- Победа: торги заканчиваются (тикер FR-AUC-05 на моках — ручка devtools), страница узнаёт по WebSocket
  const orderId = await page.evaluate((lot) => window.__sparkMocks!.finishAuction(lot), LOT_YCH);
  expect(orderId).not.toBeNull();
  await page.getByRole("link", { name: "Оформить заказ" }).click();

  // --- Бриф и оплата (FR-ORD-02, FR-PAY-06)
  await expect(page.getByRole("heading", { name: "Вы выиграли лот — оформите заказ" })).toBeVisible();
  await expect(page.getByText("Сервисный сбор 5%")).toBeVisible();
  await expect(page.getByText("1 365 ₽")).toBeVisible(); // 1 300 ₽ + 5%
  await page.getByRole("button", { name: "Перейти к оплате (ЮKassa)" }).click();
  await expect(page.getByText("Для YCH нужен референс персонажа")).toBeVisible();
  await page.getByLabel("Описание").fill("Рыжий кот Барсик в синей шляпе, зелёные глаза.");
  await page.locator('input[type="file"][aria-label="Референсы"]').setInputFiles(png("barsik.png"));
  await expect(page.getByRole("img", { name: "barsik.png" })).toBeVisible();
  await page.getByRole("button", { name: "Перейти к оплате (ЮKassa)" }).click();
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}\\?payment=return$`));
  await expect(page.getByText("Оплата прошла")).toBeVisible();
  await expect(page.getByText("1. Скетч")).toBeVisible();

  // --- Автор загружает скетч (FR-ORD-05)
  await switchUser(page, "Клиент", "Автор");
  await openNotification(page, "Заказ оплачен");
  await expect(page.getByRole("heading", { name: "Этап «Скетч»" })).toBeVisible();
  await expect(page.getByText(/Рыжий кот Барсик/)).toBeVisible(); // бриф виден Автору
  await page.locator('input[type="file"][aria-label="Файл этапа"]').setInputFiles(png("sketch.png"));
  await expect(page.getByText("sketch.png")).toBeVisible();
  await page.getByLabel("Заметка для Клиента").fill("Поза как на YCH, шляпа набросана.");
  await page.getByRole("button", { name: "Загрузить этап" }).click();
  await expectToast(page, "Этап загружен");

  // --- Клиент утверждает скетч (FR-ORD-06)
  await switchUser(page, "Автор", "Клиент");
  await openNotification(page, "Этап загружен");
  await expect(page.getByText("Поза как на YCH, шляпа набросана.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Запросить правки (осталось 2 из 2)" })).toBeEnabled();
  await page.getByRole("button", { name: "Утвердить этап" }).click();
  await expectToast(page, "Этап утверждён");

  // --- Автор загружает финал
  await switchUser(page, "Клиент", "Автор");
  await openNotification(page, "Этап утверждён");
  await expect(page.getByRole("heading", { name: "Этап «Финал»" })).toBeVisible();
  await page.locator('input[type="file"][aria-label="Файл этапа"]').setInputFiles(png("final.png"));
  await expect(page.getByText("final.png")).toBeVisible();
  await page.getByRole("button", { name: "Загрузить этап" }).click();
  await expectToast(page, "Этап загружен");

  // --- Клиент утверждает финал: заказ завершён, деньги Автору (FR-ORD-07)
  await switchUser(page, "Автор", "Клиент");
  await openNotification(page, "Этап загружен");
  await expect(page.getByRole("heading", { name: "Этап «Финал» · версия 1" })).toBeVisible();
  await page.getByRole("button", { name: "Утвердить этап" }).click();
  await page.getByRole("dialog", { name: "Утвердить «Финал»?" }).getByRole("button", { name: "Утвердить этап" }).click();
  await expect(page.getByText("Заказ завершён", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/выплачено Автору/)).toBeVisible();

  // --- Отзыв (FR-REV-01) — виден в профиле Автора
  // Звезда — это label вокруг скрытой радиокнопки: кликаем как пользователь.
  await page.locator("label", { has: page.getByRole("radio", { name: "5 из 5" }) }).click();
  await expect(page.getByRole("radio", { name: "5 из 5" })).toBeChecked();
  await page.getByLabel("Комментарий").fill("Точно по брифу и быстро!");
  await page.getByRole("button", { name: "Оставить отзыв" }).click();
  await expectToast(page, "Отзыв опубликован");
  await expect(page.getByRole("heading", { name: "Ваш отзыв" })).toBeVisible();
});
