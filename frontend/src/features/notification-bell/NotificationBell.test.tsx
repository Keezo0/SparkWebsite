import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db, orderId } from "@/mocks/data";
import { emitRealtime } from "@/mocks/handlers";
import { renderApp } from "@/test/renderApp";

describe("колокольчик (FR-NOT-01/02)", () => {
  it("показывает последние уведомления; клик открывает страницу и отмечает прочитанным", async () => {
    const { router } = renderApp("/", "client");
    await userEvent.click(await screen.findByRole("button", { name: "Уведомления: 3 непрочитанных" }));
    const menu = await screen.findByRole("menu");
    expect(await within(menu).findByText("Вашу ставку перебили")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Все уведомления" })).toBeInTheDocument();

    await userEvent.click(within(menu).getByRole("menuitem", { name: /Этап загружен/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${orderId(1042)}`));
    expect(await screen.findByRole("button", { name: "Уведомления: 2 непрочитанных" })).toBeInTheDocument();
    expect(db.notifications.find((n) => n.title === "Этап загружен")!.is_read).toBe(true);
  });

  it("«Отметить все прочитанными» обнуляет счётчик, меню остаётся открытым", async () => {
    renderApp("/", "client");
    await userEvent.click(await screen.findByRole("button", { name: "Уведомления: 3 непрочитанных" }));
    const menu = await screen.findByRole("menu");
    await userEvent.click(await within(menu).findByRole("menuitem", { name: "Отметить все прочитанными" }));
    // Пока меню открыто, Radix прячет остальную страницу от скринридера — ищем кнопку с hidden.
    expect(await screen.findByRole("button", { name: "Уведомления", hidden: true })).toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: "Отметить все прочитанными" })).not.toBeInTheDocument();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(db.notifications.filter((n) => n.userId === db.roles.client && !n.is_read)).toHaveLength(0);
  });

  it("«Все уведомления» ведёт на /notifications", async () => {
    const { router } = renderApp("/", "client");
    await userEvent.click(await screen.findByRole("button", { name: /Уведомления/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Все уведомления" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/notifications"));
  });

  it("новое уведомление приходит по WebSocket в комнату user:{id} без перезагрузки", async () => {
    renderApp("/", "client");
    await screen.findByRole("button", { name: "Уведомления: 3 непрочитанных" });
    db.notifications.unshift({
      id: crypto.randomUUID(),
      userId: db.roles.client,
      type: "OUTBID",
      title: "Вашу ставку перебили",
      body: "«YCH: котик в шляпе»: новая ставка 1 500 ₽.",
      link: null,
      is_read: false,
      created_at: new Date().toISOString(),
    });
    // Клиент мог ещё не подписаться на комнату — повторяем событие, пока счётчик не обновится.
    await waitFor(
      () => {
        emitRealtime(`user:${db.roles.client}`, "notification_created", { type: "OUTBID" });
        expect(screen.getByRole("button", { name: "Уведомления: 4 непрочитанных" })).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });
});
