import { screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";

describe("роутинг и защита маршрутов (FR-AUTH-05)", () => {
  it("гостя с защищённой страницы ведёт на /login с возвратом", async () => {
    const { router } = renderApp("/orders");
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(router.state.location.search).toBe("?next=%2Forders");
    expect(await screen.findByRole("heading", { name: "Вход" })).toBeInTheDocument();
  });

  it("после входа возвращает на исходную страницу", async () => {
    const { router } = renderApp("/login?next=%2Fdashboard%2Ftos", "client");
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/tos"));
  });

  it("не уводит на внешний адрес из ?next=", async () => {
    const { router } = renderApp("/login?next=%2F%2Fevil.example", "client");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("/dashboard открывает «Мои лоты»", async () => {
    const { router } = renderApp("/dashboard", "client");
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/lots"));
    const menu = await screen.findByRole("navigation", { name: "Меню кабинета" });
    await waitFor(() => expect(within(menu).getByRole("link", { name: "Мои лоты" })).toHaveAttribute("aria-current", "page"));
  });

  it("Клиенту ссылка «Модерация» не показывается, а страница закрыта", async () => {
    renderApp("/moderation", "client");
    expect(await screen.findByRole("heading", { name: "Раздел только для Модераторов" })).toBeInTheDocument();
    const nav = screen.getAllByRole("navigation", { name: "Основная навигация" })[0]!;
    expect(within(nav).queryByRole("link", { name: "Модерация" })).not.toBeInTheDocument();
  });

  it("Модератору доступна модерация и ссылка в шапке", async () => {
    renderApp("/moderation", "moderator");
    expect(await screen.findByRole("heading", { name: "Модерация" })).toBeInTheDocument();
    const nav = screen.getAllByRole("navigation", { name: "Основная навигация" })[0]!;
    expect(within(nav).getByRole("link", { name: "Модерация" })).toBeInTheDocument();
  });

  it("гость видит «Войти» и «Регистрация», а не колокольчик", async () => {
    renderApp("/");
    expect(await screen.findByRole("link", { name: "Войти" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Уведомления/ })).not.toBeInTheDocument();
  });

  it("вошедший видит колокольчик со счётчиком непрочитанных", async () => {
    renderApp("/", "client");
    expect(await screen.findByRole("button", { name: "Уведомления: 3 непрочитанных" })).toBeInTheDocument();
  });

  it("неизвестный адрес — страница 404", async () => {
    renderApp("/no-such-page");
    expect(await screen.findByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
  });
});
