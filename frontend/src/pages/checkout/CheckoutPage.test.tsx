import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db, findOrder, mockFile, orderId } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const png = (name = "ref.png") => new File(["png"], name, { type: "image/png" });

describe("оформление заказа (FR-ORD-02, FR-PAY-06, экран 06)", () => {
  it("YCH: сумма со сбором, бриф с обязательным референсом, затем оплата", async () => {
    const { router } = renderApp(`/checkout/${orderId(1050)}`, "client");
    expect(await screen.findByRole("heading", { name: "Вы выиграли лот — оформите заказ" })).toBeInTheDocument();
    expect(screen.getByText(/осталось/)).toBeInTheDocument();
    expect(screen.getByText("Сервисный сбор 5%")).toBeInTheDocument();
    expect(screen.getByText("3 150 ₽")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Перейти к оплате (ЮKassa)" }));
    expect(await screen.findByText("Опишите, что нарисовать")).toBeInTheDocument();
    expect(screen.getByText("Для YCH нужен референс персонажа")).toBeInTheDocument();
    expect(findOrder(orderId(1050))!.status).toBe("AWAITING_PAYMENT");

    await userEvent.type(screen.getByLabelText("Описание"), "Мой кот Барсик, рыжий, с зелёными глазами.");
    await userEvent.upload(screen.getByLabelText("Референсы", { selector: "input" }), png("barsik.png"));
    expect(await screen.findByRole("img", { name: "barsik.png" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Пожелания по срокам"), "к Новому году");
    await userEvent.click(screen.getByRole("button", { name: "Перейти к оплате (ЮKassa)" }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${orderId(1050)}`));
    expect(router.state.location.search).toBe("?payment=return");
    expect(await screen.findByText("Оплата прошла")).toBeInTheDocument();
    const order = findOrder(orderId(1050))!;
    expect(order.status).toBe("IN_PROGRESS");
    expect(order.brief).toMatchObject({ text: "Мой кот Барсик, рыжий, с зелёными глазами.", deadline_wish: "к Новому году" });
    expect(order.brief!.references.map((f) => f.original_name)).toEqual(["barsik.png"]);
  });

  it("адопт оплачивается без брифа", async () => {
    const { router } = renderApp(`/checkout/${orderId(1043)}`, "client");
    expect(await screen.findByText("Бриф не нужен")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Перейти к оплате (ЮKassa)" }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${orderId(1043)}`));
    expect(findOrder(orderId(1043))!.status).toBe("IN_PROGRESS");
    // Этап «Передача» появился после оплаты (FR-ORD-04).
    expect(await screen.findByText("1. Передача")).toBeInTheDocument();
  });

  it("после дедлайна оплаты заказ отменяется, у Клиента — отметка о неоплате (FR-ORD-03)", async () => {
    renderApp(`/checkout/${orderId(1050)}`, "client");
    // renderApp сбрасывает базу — сдвигаем дедлайн уже в новой, до ответа сервера.
    const order = findOrder(orderId(1050))!;
    order.payment_deadline = Date.now() - 1000;
    const unpaidBefore = db.users.find((u) => u.id === order.buyerId)!.unpaid_count;
    expect(await screen.findByRole("heading", { name: "Срок оплаты истёк" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Перейти к оплате (ЮKassa)" })).not.toBeInTheDocument();
    expect(order).toMatchObject({ status: "CANCELLED", cancel_reason_type: "UNPAID" });
    expect(db.users.find((u) => u.id === order.buyerId)!.unpaid_count).toBe(unpaidBefore + 1);
  });

  it("оплаченный заказ не оформляется повторно", async () => {
    renderApp(`/checkout/${orderId(1042)}`, "client");
    expect(await screen.findByRole("heading", { name: "Заказ уже оплачен" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Открыть заказ" })).toHaveAttribute("href", `/orders/${orderId(1042)}`);
  });

  it("оформляет только победитель", async () => {
    renderApp(`/checkout/${orderId(1051)}`, "author");
    expect(await screen.findByRole("heading", { name: "Заказ не найден" })).toBeInTheDocument();
    expect(db.orders.find((o) => o.number === 1051)!.status).toBe("AWAITING_PAYMENT");
  });
});

describe("миниатюры референсов не протухают (приватная ссылка живёт 15 минут)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("только что загруженный референс показывается из самого файла, а не по ссылке сервера", async () => {
    const createObjectURL = vi.fn(() => "blob:local-preview");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    renderApp(`/checkout/${orderId(1050)}`, "client");
    await userEvent.upload(await screen.findByLabelText("Референсы", { selector: "input" }), png("barsik.png"));
    expect(await screen.findByRole("img", { name: "barsik.png" })).toHaveAttribute("src", "blob:local-preview");

    await userEvent.click(screen.getByRole("button", { name: "Удалить barsik.png" }));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:local-preview");
  });

  it("референсы сохранённого брифа получают свежие ссылки, когда заказ перечитан", async () => {
    const ref = { ...mockFile("pose.png"), url: "https://files.test/pose.png?sig=old" };
    const { queryClient } = renderApp(`/checkout/${orderId(1050)}`, "client"); // renderApp заново наполняет моки
    findOrder(orderId(1050))!.brief = { text: "Кот Барсик", references: [ref], deadline_wish: null };
    expect(await screen.findByRole("img", { name: "pose.png" })).toHaveAttribute("src", ref.url);

    findOrder(orderId(1050))!.brief!.references = [{ ...ref, url: "https://files.test/pose.png?sig=new" }];
    await queryClient.refetchQueries({ queryKey: ["orders", "detail", orderId(1050)] });
    await waitFor(() =>
      expect(screen.getByRole("img", { name: "pose.png" })).toHaveAttribute("src", "https://files.test/pose.png?sig=new"),
    );
  });
});
