import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const clientUser = () => db.users.find((u) => u.email === "user@spark.test")!;
const save = () => userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

describe("профиль и выплаты (FR-PROF-01, FR-PAY-05, FR-NOT-05)", () => {
  it("сохраняет имя, описание и приём заказов", async () => {
    renderApp("/dashboard/profile", "client");
    const name = await screen.findByLabelText("Отображаемое имя");
    await userEvent.clear(name);
    await userEvent.type(name, "Новое имя");
    await userEvent.type(screen.getByLabelText("О себе"), "Рисую котиков");
    await userEvent.click(screen.getByRole("radio", { name: "Лист ожидания" }));
    await save();
    expect(await screen.findByText("Профиль сохранён")).toBeInTheDocument();
    expect(clientUser()).toMatchObject({ display_name: "Новое имя", bio: "Рисую котиков", availability: "WAITLIST" });
  });

  it("пустое имя и неверный username не отправляются", async () => {
    renderApp("/dashboard/profile", "client");
    await userEvent.clear(await screen.findByLabelText("Отображаемое имя"));
    const username = screen.getByLabelText("Username");
    await userEvent.clear(username);
    await userEvent.type(username, "Не латиница");
    await save();
    expect(await screen.findByText("Введите имя")).toBeInTheDocument();
    expect(screen.getByText("3–30 символов: строчные латинские буквы, цифры и _")).toBeInTheDocument();
    expect(clientUser().display_name).toBe("Пользователь 42");
  });

  it("занятый username — ошибка у поля", async () => {
    renderApp("/dashboard/profile", "client");
    const username = await screen.findByLabelText("Username");
    await userEvent.clear(username);
    await userEvent.type(username, "author");
    await save();
    expect(await screen.findByText("Этот username уже занят")).toBeInTheDocument();
  });

  it("отключает дублирование уведомлений на почту", async () => {
    renderApp("/dashboard/profile", "client");
    const toggle = await screen.findByRole("checkbox", { name: /Дублировать важные уведомления/ });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    await save();
    await screen.findByText("Профиль сохранён");
    expect(clientUser().email_notifications).toBe(false);
  });

  it("кошелёк ЮMoney: проверка номера и сохранение с маской", async () => {
    renderApp("/dashboard/profile", "client");
    expect(await screen.findByText("Способ выплат не привязан")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "Или кошелёк ЮMoney" }));
    const wallet = screen.getByLabelText("Номер кошелька ЮMoney");
    await save();
    expect(await screen.findByText("Введите номер кошелька ЮMoney")).toBeInTheDocument();
    await userEvent.type(wallet, "12345");
    await save();
    expect(await screen.findByText("Номер начинается с 41001 и содержит 11–20 цифр")).toBeInTheDocument();

    await userEvent.clear(wallet);
    await userEvent.type(wallet, "4100 1234 5678 9");
    await save();
    await screen.findByText("Профиль сохранён");
    expect(clientUser()).toMatchObject({ payout_method: "YOOMONEY", payout_display: "4100 •••• 6789" });
    expect(await screen.findByText(/на кошелёк ЮMoney/)).toBeInTheDocument();
  });

  it("карта из виджета ЮKassa привязывается кнопкой «Сохранить»", async () => {
    renderApp("/dashboard/profile", "client");
    await userEvent.click(await screen.findByRole("button", { name: "Привязать тестовую карту" }));
    expect(screen.getByText(/Карта получена/)).toBeInTheDocument();
    await save();
    await waitFor(() => expect(clientUser().payout_method).toBe("CARD"));
    expect(await screen.findByText(/на карту/)).toBeInTheDocument();
  });
});
