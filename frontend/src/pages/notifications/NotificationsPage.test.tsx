import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db, orderId } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const list = () => screen.findByRole("list", { name: "Список уведомлений" });
const clientUser = () => db.users.find((u) => u.id === db.roles.client)!;

describe("уведомления (FR-NOT-01, FR-NOT-05, экран 15)", () => {
  it("список с кнопками перехода; кнопка открывает страницу и отмечает уведомление прочитанным", async () => {
    const { router } = renderApp("/notifications", "client");
    const items = await list();
    expect(within(items).getByText("Вашу ставку перебили")).toBeInTheDocument();
    expect(within(items).getByText("5 мин назад")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Непрочитанные (3)" })).toBeInTheDocument();

    const card = within(items).getByText("Вы выиграли аукцион").closest("li")!;
    await userEvent.click(within(card).getByRole("button", { name: "Оплатить" }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/checkout/${orderId(1050)}`));
    expect(db.notifications.find((n) => n.title === "Вы выиграли аукцион")!.is_read).toBe(true);
  });

  it("вкладка «Непрочитанные» и «Отметить все прочитанными»", async () => {
    const { router } = renderApp("/notifications", "client");
    await userEvent.click(await screen.findByRole("tab", { name: "Непрочитанные (3)" }));
    await waitFor(() => expect(router.state.location.search).toBe("?tab=unread"));
    await waitFor(async () => expect(within(await list()).getAllByRole("listitem")).toHaveLength(3));

    await userEvent.click(screen.getByRole("button", { name: "Отметить все прочитанными" }));
    expect(await screen.findByText("Всё прочитано")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Непрочитанные" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Отметить все прочитанными" })).toBeDisabled();
  });

  it("переключатель писем; письма о деньгах приходят всегда", async () => {
    renderApp("/notifications", "client");
    const toggle = await screen.findByRole("checkbox", { name: "Дублировать важные уведомления на почту" });
    expect(screen.getByText("Письма об оплате, возврате и выплате приходят всегда.")).toBeInTheDocument();
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    expect(await screen.findByText("Письма отключены")).toBeInTheDocument();
    expect(clientUser().email_notifications).toBe(false);
    expect(toggle).not.toBeChecked();
  });
});
