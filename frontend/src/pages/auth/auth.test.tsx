import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/shared/api/tokenStore";
import { renderApp } from "@/test/renderApp";

describe("вход (FR-AUTH-02)", () => {
  it("неверный пароль — сообщение сервера", async () => {
    renderApp("/login");
    await userEvent.type(await screen.findByLabelText("Email"), "user@spark.test");
    await userEvent.type(screen.getByLabelText("Пароль"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));
    expect(await screen.findByText("Неверный email или пароль")).toBeInTheDocument();
  });

  it("успешный вход ведёт на ?next=", async () => {
    const { router } = renderApp(`/login?next=${encodeURIComponent("/dashboard/profile")}`);
    await userEvent.type(await screen.findByLabelText("Email"), "user@spark.test");
    await userEvent.type(screen.getByLabelText("Пароль"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/profile"));
  });

  it("вход чистит кэш запросов: данные прежнего пользователя не показываются новому (FR-ORD-09)", async () => {
    const { router, queryClient } = renderApp("/login");
    // Так остаётся заказ Автора, если ответ на его действие пришёл уже после выхода.
    queryClient.setQueryData(["orders", "detail", "x"], { my_role: "artist" });
    await userEvent.type(await screen.findByLabelText("Email"), "user@spark.test");
    await userEvent.type(screen.getByLabelText("Пароль"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(queryClient.getQueryData(["orders", "detail", "x"])).toBeUndefined();
  });

  it("сессия протухла посреди работы — вход сбрасывается, кэш прежнего пользователя очищается", async () => {
    const { router, queryClient } = renderApp("/orders", "client");
    expect(await screen.findByRole("heading", { name: "Мои заказы" })).toBeInTheDocument();
    queryClient.setQueryData(["orders", "detail", "x"], { my_role: "buyer" });
    // Так делает клиент API, когда refresh-cookie больше не принимается.
    act(() => tokenStore.set(null));
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(queryClient.getQueryData(["orders", "detail", "x"])).toBeUndefined();
  });
});

describe("регистрация (FR-AUTH-01, FR-NOT-06)", () => {
  async function fill({
    email = "new@spark.test",
    username = "new_artist",
    password = "secret123",
    repeat = undefined as string | undefined,
    rules = true,
  } = {}) {
    await userEvent.type(await screen.findByLabelText("Email"), email);
    await userEvent.type(screen.getByLabelText("Username"), username);
    await userEvent.type(screen.getByLabelText("Пароль"), password);
    await userEvent.type(screen.getByLabelText("Повторите пароль"), repeat ?? password);
    if (rules) await userEvent.click(screen.getByRole("checkbox", { name: "Принимаю правила платформы" }));
    await userEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
  }

  it("проверяет поля до отправки", async () => {
    renderApp("/register");
    await fill({ email: "not-an-email", username: "Bad Name", password: "short", repeat: "other", rules: false });
    expect(await screen.findByText("Проверьте email: например, you@mail.ru")).toBeInTheDocument();
    expect(screen.getByText("3–30 символов: строчные латинские буквы, цифры и _")).toBeInTheDocument();
    expect(screen.getByText("Пароль — не менее 8 символов")).toBeInTheDocument();
    expect(screen.getByText("Пароли не совпадают")).toBeInTheDocument();
    expect(screen.getByText("Примите правила платформы, чтобы создать аккаунт")).toBeInTheDocument();
  });

  it("занятый username подсвечивает поле", async () => {
    renderApp("/register");
    await fill({ username: "author" });
    expect(await screen.findByText("Этот username уже занят")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toHaveAttribute("aria-invalid", "true");
  });

  it("занятый email подсвечивает поле", async () => {
    renderApp("/register");
    await fill({ email: "user@spark.test" });
    expect(await screen.findByText(/Этот email уже зарегистрирован/)).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("после регистрации — вход, тост и напоминание подтвердить email", async () => {
    const { router } = renderApp("/register");
    await fill();
    expect(await screen.findByText("Аккаунт создан")).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(await screen.findByText("Подтвердите email.")).toBeInTheDocument();
  });
});

describe("подтверждение email (FR-NOT-06)", () => {
  it("успех убирает напоминание", async () => {
    const { router } = renderApp("/register");
    await userEvent.type(await screen.findByLabelText("Email"), "fresh@spark.test");
    await userEvent.type(screen.getByLabelText("Username"), "fresh_one");
    await userEvent.type(screen.getByLabelText("Пароль"), "secret123");
    await userEvent.type(screen.getByLabelText("Повторите пароль"), "secret123");
    await userEvent.click(screen.getByRole("checkbox", { name: "Принимаю правила платформы" }));
    await userEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
    expect(await screen.findByText("Подтвердите email.")).toBeInTheDocument();

    await router.navigate("/verify-email?token=ok-token");
    expect(await screen.findByRole("heading", { name: "Адрес подтверждён" })).toBeInTheDocument();
    await router.navigate("/");
    await screen.findByText(/Найдено \d+ лот/);
    expect(screen.queryByText("Подтвердите email.")).not.toBeInTheDocument();
  });

  it("устаревшая ссылка", async () => {
    renderApp("/verify-email?token=expired-1");
    expect(await screen.findByRole("heading", { name: "Адрес не подтверждён" })).toBeInTheDocument();
    expect(screen.getByText(/действует 24 часа/)).toBeInTheDocument();
  });

  it("ссылка без токена", async () => {
    renderApp("/verify-email");
    expect(await screen.findByRole("heading", { name: "Ссылка неполная" })).toBeInTheDocument();
  });
});
