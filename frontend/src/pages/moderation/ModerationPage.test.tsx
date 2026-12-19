import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db, findOrder, orderId } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const CRITERIA = [
  "Превью — собственные работы автора",
  "Категория соответствует содержанию",
  "NSFW отмечен верно",
  "В описании указано, что входит в работу",
  "Контент не нарушает правила",
];
const lotByTitle = (title: string) => db.lots.find((l) => l.title === title)!;
const queue = (name: string) => screen.findByRole("list", { name });

describe("модерация лотов (FR-AUTH-04, экран 14)", () => {
  it("очередь в порядке отправки, счётчики во вкладках, карточка проверки первого лота", async () => {
    renderApp("/moderation", "moderator");
    const items = within(await queue("Лоты на проверке")).getAllByRole("button");
    expect(items[0]).toHaveTextContent("«Лесной дух 2» @mira");
    // Отправлен 5 ч назад (минус миллисекунды теста — «4 ч назад»), на проверку 24 ч.
    expect(items[0]).toHaveTextContent(/отправлен [45] ч назад · осталось 1[89]\sч/);
    expect(items[0]).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("tab", { name: "Лоты (5)" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "Споры (2)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Лесной дух 2" })).toBeInTheDocument();
    expect(screen.getByText(/@mira · ToS v\d+ · выплаты: способ привязан/)).toBeInTheDocument();
  });

  it("одобрить можно только после проверки всех критериев", async () => {
    renderApp("/moderation", "moderator");
    const approve = await screen.findByRole("button", { name: "Одобрить" });
    expect(approve).toBeDisabled();
    expect(approve).toHaveAccessibleDescription("Отметьте все критерии, чтобы одобрить лот.");
    for (const c of CRITERIA) await userEvent.click(screen.getByRole("checkbox", { name: c }));
    expect(approve).toBeEnabled();
    await userEvent.click(approve);
    expect(await screen.findByText("Лот одобрен")).toBeInTheDocument();
    expect(lotByTitle("Лесной дух 2").status).toBe("SCHEDULED");
    // Следующий лот очереди открывается сам.
    expect(await screen.findByRole("heading", { name: "Портрет в стиле аниме" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Лоты (4)" })).toBeInTheDocument();
  });

  it("отклонение требует причину, Автор её увидит", async () => {
    renderApp("/moderation", "moderator");
    const item = within(await queue("Лоты на проверке")).getByRole("button", { name: /Ночная сова/ });
    await userEvent.click(item);
    expect(await screen.findByRole("heading", { name: "Ночная сова" })).toBeInTheDocument();
    expect(screen.getByText("NSFW")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Отклонить" }));
    expect(await screen.findByText(/Укажите причину отказа/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Причина отказа (обязательна при отклонении)"), "Превью не являются работами автора");
    await userEvent.click(screen.getByRole("button", { name: "Отклонить" }));
    expect(await screen.findByText("Лот отклонён")).toBeInTheDocument();
    expect(lotByTitle("Ночная сова")).toMatchObject({ status: "REJECTED", rejection_reason: "Превью не являются работами автора" });
  });

  it("не Модератору страница недоступна", async () => {
    renderApp("/moderation", "client");
    expect(await screen.findByRole("heading", { name: "Раздел только для Модераторов" })).toBeInTheDocument();
  });
});

describe("модерация споров (FR-ORD-12, экран 16)", () => {
  it("очередь споров: старые сверху, основание и остаток времени; позиции сторон и история", async () => {
    renderApp("/moderation?tab=disputes", "moderator");
    const items = within(await queue("Открытые споры")).getAllByRole("button");
    expect(items[0]).toHaveTextContent("Заказ #987 · Коммишен");
    expect(items[0]).toHaveTextContent(/нет ответа на правки 7 дн · осталось 1\d ч/);
    // Спор открыт 7 ч назад, на решение 48 ч.
    expect(items[1]).toHaveTextContent(/Заказ #1038 · YCH.*срок выполнения прошёл · осталось 1\sдн 1[67]\sч/);

    await userEvent.click(items[1]!);
    expect(await screen.findByRole("heading", { name: "Спор по заказу #1038" })).toBeInTheDocument();
    expect(screen.getByText(/финал так и не загружен/)).toBeInTheDocument();
    expect(screen.getByText(/Заболела, финал будет готов/)).toBeInTheDocument();
    const history = (await screen.findAllByRole("table", { name: "История заказа" }))[0]!;
    expect(within(history).getByText("Клиент открыл спор")).toBeInTheDocument();
  });

  it("продолжить заказ: продление срока и обязательный комментарий", async () => {
    renderApp("/moderation?tab=disputes", "moderator");
    await userEvent.click(within(await queue("Открытые споры")).getByRole("button", { name: /Заказ #1038/ }));
    await screen.findByRole("heading", { name: "Спор по заказу #1038" });
    await userEvent.click(screen.getByRole("button", { name: "Вынести решение" }));
    expect(await screen.findByText("Выберите решение")).toBeInTheDocument();
    expect(screen.getByText("Объясните решение сторонам")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Продолжить заказ и продлить срок" }));
    const days = screen.getByLabelText("Продлить на, дней");
    expect(days).toHaveValue(7);
    await userEvent.clear(days);
    await userEvent.type(days, "5");
    await userEvent.type(screen.getByLabelText("Комментарий для сторон (обязателен)"), "Скетч утверждён, Автор на связи.");
    const before = findOrder(orderId(1038))!.work_deadline!;
    await userEvent.click(screen.getByRole("button", { name: "Вынести решение" }));
    expect(await screen.findByText("Решение вынесено")).toBeInTheDocument();
    const order = findOrder(orderId(1038))!;
    expect(order.status).toBe("IN_PROGRESS");
    expect(order.disputes[0]).toMatchObject({ status: "RESOLVED_CONTINUE", extend_days: 5 });
    expect(order.work_deadline!).toBeGreaterThan(before);
    await waitFor(() => expect(screen.getByRole("tab", { name: "Споры (1)" })).toBeInTheDocument());
  });

  it("вернуть деньги: REFUND, заказ отменён", async () => {
    renderApp("/moderation?tab=disputes", "moderator");
    await screen.findByRole("heading", { name: "Спор по заказу #987" });
    await userEvent.click(screen.getByRole("radio", { name: "Вернуть деньги Клиенту (REFUND, заказ отменяется)" }));
    expect(screen.queryByLabelText("Продлить на, дней")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Комментарий для сторон (обязателен)"), "Автор не ответил на правки за 7 дней.");
    await userEvent.click(screen.getByRole("button", { name: "Вынести решение" }));
    expect(await screen.findByText("Решение вынесено")).toBeInTheDocument();
    const order = findOrder(orderId(987))!;
    expect(order).toMatchObject({ status: "CANCELLED", cancel_reason_type: "DISPUTE_REFUND" });
    expect(order.transactions.at(-1)).toMatchObject({ type: "REFUND", amount: order.amount + order.service_fee });
  });
});
