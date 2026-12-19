import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { orderId } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const ordersTable = async () => (await screen.findAllByRole("table", { name: "Заказы" }))[0]!;

describe("мои заказы (экран 07)", () => {
  it("«Я покупаю»: статус, этап, сумма со сбором и действие по строке", async () => {
    renderApp("/orders", "client");
    const table = await ordersTable();
    const row = within(table).getByRole("link", { name: "YCH: котик в шляпе" }).closest("tr")!;
    expect(within(row).getByText("В работе")).toBeInTheDocument();
    expect(within(row).getByText("Финал — на проверке")).toBeInTheDocument();
    expect(within(row).getByText("1 260 ₽")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Открыть заказ #1042" })).toHaveAttribute("href", `/orders/${orderId(1042)}`);

    expect(within(table).getByRole("link", { name: "Оплатить заказ #1043" })).toHaveAttribute("href", `/checkout/${orderId(1043)}`);
    expect(within(table).getByRole("link", { name: "Оставить отзыв: заказ #1031" })).toHaveAttribute(
      "href",
      `/orders/${orderId(1031)}#review`,
    );
  });

  it("фильтр по статусу хранится в URL; у неоплаченного отменённого заказа действия нет", async () => {
    const { router } = renderApp("/orders", "client");
    await ordersTable();
    await userEvent.click(screen.getByRole("radio", { name: "Отменён" }));
    await waitFor(() => expect(router.state.location.search).toBe("?status=cancelled"));
    const table = await ordersTable();
    await waitFor(() => expect(within(table).queryByText("YCH: котик в шляпе")).not.toBeInTheDocument());
    const row = within(table).getByRole("link", { name: "Ночная лиса" }).closest("tr")!;
    expect(within(row).getByText("Отменён (не оплачен)")).toBeInTheDocument();
    expect(within(row).queryByRole("link", { name: /Открыть|Оплатить/ })).not.toBeInTheDocument();
  });

  it("«В работе» включает заказы в споре", async () => {
    renderApp("/orders?status=work", "client");
    const table = await ordersTable();
    expect(within(table).getByText("YCH: дуэт на крыше")).toBeInTheDocument();
    expect(within(table).getByText("Спор открыт")).toBeInTheDocument();
    expect(within(table).queryByText("Лесной дух")).not.toBeInTheDocument();
  });

  it("«Я продаю»: заказы Автора, сумма без сбора, Автор не платит", async () => {
    const { router } = renderApp("/orders", "author");
    await userEvent.click(await screen.findByRole("tab", { name: "Я продаю" }));
    await waitFor(() => expect(router.state.location.search).toBe("?role=artist"));
    const table = await ordersTable();
    const row = (await within(table).findByRole("link", { name: "Лесной дух" })).closest("tr")!;
    expect(within(row).getByText("Ждёт оплаты")).toBeInTheDocument();
    expect(within(row).queryByRole("link", { name: /Оплатить/ })).not.toBeInTheDocument();
    expect(within(row).getByRole("link", { name: /Открыть заказ/ })).toBeInTheDocument();
  });

  it("пустой список подсказывает, где взять заказы", async () => {
    renderApp("/orders?role=artist", "client");
    expect(await screen.findByText("Когда ваш лот выиграют или выкупят, заказ появится здесь.")).toBeInTheDocument();
  });
});
