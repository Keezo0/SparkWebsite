import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { findOrder, orderId } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const png = (name = "file.png") => new File(["png"], name, { type: "image/png" });

describe("страница заказа (FR-ORD-04…10, экран 08)", () => {
  it("Клиент видит этапы, файл с заметкой, счётчик правок, автоутверждение, бриф и журнал", async () => {
    renderApp(`/orders/${orderId(1042)}`, "client");
    expect(await screen.findByRole("heading", { name: "Заказ #1042 · «YCH: котик в шляпе»" })).toBeInTheDocument();
    expect(screen.getByText("1. Скетч")).toBeInTheDocument();
    expect(screen.getByText("2. Финал").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.getByText("на проверке у Клиента")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Этап «Финал» · версия 2" })).toBeInTheDocument();
    expect(screen.getByText("Исправила цвет шляпы, как просили.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Запросить правки (осталось 1 из 2)" })).toBeEnabled();
    expect(screen.getByText(/Автоутверждение через/)).toHaveTextContent(/Автоутверждение через 6\sдн 2\d\sч/);
    expect(screen.getByText("1 260 ₽")).toBeInTheDocument();
    expect(screen.getByText(/удержано ЮKassa/)).toBeInTheDocument();
    expect(screen.getByText(/рыжий кот в синей шляпе/)).toBeInTheDocument();
    const log = screen.getByRole("heading", { name: "Журнал событий" }).parentElement!;
    expect(within(log).getByText(/Скетч утверждён/)).toBeInTheDocument();
  });

  it("Клиент запрашивает правки — счётчик растёт, Автор видит комментарий", async () => {
    renderApp(`/orders/${orderId(1042)}`, "client");
    await userEvent.click(await screen.findByRole("button", { name: "Запросить правки (осталось 1 из 2)" }));
    await userEvent.click(screen.getByRole("button", { name: "Отправить правки" }));
    expect(await screen.findByText("Опишите, что исправить")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Комментарий"), "Добавьте перо на шляпу.");
    await userEvent.click(screen.getByRole("button", { name: "Отправить правки" }));
    expect(await screen.findByText("Правки запрошены")).toBeInTheDocument();
    const stage = findOrder(orderId(1042))!.stages[1]!;
    expect(stage).toMatchObject({ status: "REVISION_REQUESTED", revisions_used: 2 });
    expect(await screen.findByText(/Автор работает над этапом/)).toBeInTheDocument();
  });

  it("лимит правок исчерпан — кнопка заблокирована с объяснением (FR-ORD-06)", async () => {
    renderApp(`/orders/${orderId(1042)}`, "client");
    findOrder(orderId(1042))!.stages[1]!.revisions_used = 2;
    const button = await screen.findByRole("button", { name: "Запросить правки (осталось 0 из 2)" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/Лимит правок по ToS исчерпан/);
  });

  it("утверждение финала завершает заказ, деньги уходят Автору, открывается отзыв (FR-ORD-07, FR-REV-01)", async () => {
    renderApp(`/orders/${orderId(1042)}`, "client");
    await userEvent.click(await screen.findByRole("button", { name: "Утвердить этап" }));
    const dialog = await screen.findByRole("dialog", { name: "Утвердить «Финал»?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Утвердить этап" }));
    expect(await screen.findByText("Этап утверждён")).toBeInTheDocument();
    expect(await screen.findByText("Заказ завершён")).toBeInTheDocument();
    expect(screen.getByText(/выплачено Автору/)).toBeInTheDocument();
    const order = findOrder(orderId(1042))!;
    expect(order.status).toBe("COMPLETED");
    expect(order.transactions.map((t) => t.type)).toEqual(["HOLD", "RELEASE"]);

    await userEvent.click(screen.getByRole("button", { name: "Оставить отзыв" }));
    expect(await screen.findByText("Поставьте оценку")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "5 из 5" }));
    await userEvent.type(screen.getByLabelText("Комментарий"), "Быстро и точно по брифу!");
    await userEvent.click(screen.getByRole("button", { name: "Оставить отзыв" }));
    expect(await screen.findByText("Отзыв опубликован")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Ваш отзыв" })).toBeInTheDocument();
    expect(order.review).toMatchObject({ rating: 5, comment: "Быстро и точно по брифу!" });
  });

  it("Автор загружает файл этапа с заметкой (FR-ORD-05)", async () => {
    renderApp(`/orders/${orderId(1045)}`, "author");
    expect(await screen.findByRole("heading", { name: "Этап «Цвет»" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Загрузить этап" }));
    expect(await screen.findByText("Загрузите файл этапа")).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText("Файл этапа", { selector: "input" }), png("color.png"));
    expect(await screen.findByText("color.png")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Заметка для Клиента"), "Тёплая палитра, как в брифе.");
    await userEvent.click(screen.getByRole("button", { name: "Загрузить этап" }));
    expect(await screen.findByText("Этап загружен")).toBeInTheDocument();
    expect(await screen.findByText("Этап на проверке у Клиента.")).toBeInTheDocument();
    expect(findOrder(orderId(1045))!.stages[1]).toMatchObject({ status: "SUBMITTED", version: 1, note: "Тёплая палитра, как в брифе." });
  });

  it("Автор отменяет заказ только с причиной, Клиенту — полный возврат (FR-ORD-08)", async () => {
    renderApp(`/orders/${orderId(1045)}`, "author");
    await userEvent.click(await screen.findByRole("button", { name: "Отменить заказ" }));
    const dialog = await screen.findByRole("dialog", { name: "Отменить заказ #1045?" });
    expect(dialog).toHaveTextContent("3 675 ₽");
    await userEvent.click(within(dialog).getByRole("button", { name: "Отменить заказ" }));
    expect(await within(dialog).findByText("Объясните Клиенту причину отмены")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Причина"), "Не успеваю по здоровью.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Отменить заказ" }));
    expect(await screen.findByText("Заказ отменён")).toBeInTheDocument();
    expect(await screen.findByText(/Причина: Не успеваю по здоровью\./)).toBeInTheDocument();
    const order = findOrder(orderId(1045))!;
    expect(order).toMatchObject({ status: "CANCELLED", cancel_reason_type: "ARTIST_CANCELLED" });
    expect(order.transactions.at(-1)).toMatchObject({ type: "REFUND", amount: order.amount + order.service_fee });
  });

  it("Клиент не может отменить оплаченный заказ", async () => {
    renderApp(`/orders/${orderId(1045)}`, "client");
    await screen.findByRole("heading", { name: /Заказ #1045/ });
    expect(screen.queryByRole("button", { name: "Отменить заказ" })).not.toBeInTheDocument();
  });

  it("чужой заказ — 404 (FR-ORD-09)", async () => {
    renderApp(`/orders/${orderId(1042)}`, "mira");
    expect(await screen.findByRole("heading", { name: "Заказ не найден" })).toBeInTheDocument();
  });

  it("заказ, ждущий оплаты: Клиенту — «Оплатить», Автору — ожидание", async () => {
    renderApp(`/orders/${orderId(1051)}`, "author");
    expect(await screen.findByText("Ждём оплату от Клиента")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Оплатить" })).not.toBeInTheDocument();
  });
});

describe("спор (FR-ORD-11, FR-ORD-12)", () => {
  it("до срока кнопка неактивна и подсказывает, когда станет доступна", async () => {
    renderApp(`/orders/${orderId(1042)}`, "client");
    const button = await screen.findByRole("button", { name: "Открыть спор" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/Станет доступен \d\d\.\d\d \d\d:\d\d/);
  });

  it("срок прошёл — Клиент открывает спор с причиной, заказ уходит в DISPUTE", async () => {
    renderApp(`/orders/${orderId(1045)}`, "client");
    await userEvent.click(await screen.findByRole("button", { name: "Открыть спор" }));
    const dialog = await screen.findByRole("dialog", { name: "Открыть спор" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Открыть спор" }));
    expect(await within(dialog).findByText("Опишите, что случилось")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Причина"), "Срок прошёл, а «Цвет» так и не загружен.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Открыть спор" }));
    expect(await screen.findByText("Спор открыт")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: /Заказ в споре, решение до/ })).toBeInTheDocument();
    expect(screen.getByText("Пока идёт спор, загрузка этапов и автоутверждение приостановлены.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Открыть спор" })).not.toBeInTheDocument();
    expect(findOrder(orderId(1045))!.status).toBe("DISPUTE");
  });

  it("Автор видит спор и обновляет объяснение", async () => {
    renderApp(`/orders/${orderId(1038)}`, "author");
    expect(await screen.findByRole("heading", { name: /Заказ в споре, решение до/ })).toBeInTheDocument();
    expect(screen.getByText(/финал так и не загружен/)).toBeInTheDocument();
    const reply = screen.getByLabelText("Ваше объяснение");
    expect(reply).toHaveValue("Заболела, финал будет готов за 3–4 дня. Скетч утверждён, работа в процессе.");
    await userEvent.clear(reply);
    await userEvent.type(reply, "Финал загружу завтра.");
    await userEvent.click(screen.getByRole("button", { name: "Обновить объяснение" }));
    expect(await screen.findByText("Объяснение отправлено")).toBeInTheDocument();
    expect(findOrder(orderId(1038))!.disputes[0]!.artist_reply).toBe("Финал загружу завтра.");
  });

  it("Клиент видит объяснение Автора", async () => {
    renderApp(`/orders/${orderId(1038)}`, "client");
    expect(await screen.findByText(/Заболела, финал будет готов/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Ваше объяснение")).not.toBeInTheDocument();
  });

  it("решение Модератора с комментарием видно обеим сторонам", async () => {
    renderApp(`/orders/${orderId(1038)}`, "client");
    // Модератор продлил срок — правим базу до ответа сервера.
    const order = findOrder(orderId(1038))!;
    Object.assign(order.disputes[0]!, {
      status: "RESOLVED_CONTINUE",
      extend_days: 7,
      resolution_comment: "Скетч утверждён, Автор на связи — продлеваем срок.",
      resolved_at: Date.now(),
    });
    order.status = "IN_PROGRESS";
    expect(await screen.findByText("Спор решён в пользу Автора: срок продлён на 7 дней")).toBeInTheDocument();
    expect(screen.getByText(/Комментарий Модератора: Скетч утверждён, Автор на связи/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Заказ в споре/ })).not.toBeInTheDocument();
  });
});

describe("сбой фонового обновления заказа", () => {
  it("не заменяет загруженный заказ экраном ошибки — начатый текст правок сохраняется", async () => {
    const { queryClient } = renderApp(`/orders/${orderId(1042)}`, "client");
    await userEvent.click(await screen.findByRole("button", { name: "Запросить правки (осталось 1 из 2)" }));
    await userEvent.type(screen.getByLabelText("Комментарий"), "Добавьте перо");

    server.use(
      http.get("*/api/v1/orders/:orderId", () =>
        HttpResponse.json({ code: "INTERNAL", message: "Сервер недоступен", details: {} }, { status: 500 }),
      ),
    );
    await queryClient.refetchQueries({ queryKey: ["orders", "detail", orderId(1042)] });
    expect(queryClient.getQueryState(["orders", "detail", orderId(1042)])?.status).toBe("error");
    await act(() => new Promise((resolve) => setTimeout(resolve, 50))); // даём React перерисовать страницу

    expect(screen.queryByText("Заказ не загрузился")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Комментарий")).toHaveValue("Добавьте перо");
  });
});
