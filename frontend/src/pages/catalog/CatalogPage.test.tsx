import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { renderApp } from "@/test/renderApp";

describe("каталог", () => {
  it("загружает лоты и показывает счётчик", async () => {
    renderApp("/");
    expect(await screen.findByText("Найдено 30 лотов")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(24);
    expect(screen.getByRole("button", { name: "Показать ещё" })).toBeInTheDocument();
  });

  it("«Показать ещё» догружает следующую страницу по курсору", async () => {
    renderApp("/");
    await userEvent.click(await screen.findByRole("button", { name: "Показать ещё" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(30));
    expect(screen.queryByRole("button", { name: "Показать ещё" })).not.toBeInTheDocument();
  });

  it("следующая страница не загрузилась — сообщение и повтор, уже показанные лоты остаются", async () => {
    let failNext = true;
    server.use(
      http.get("*/api/v1/lots", ({ request }) => {
        if (!new URL(request.url).searchParams.has("cursor") || !failNext) return undefined; // дальше — обычный мок
        failNext = false;
        return HttpResponse.json({ code: "INTERNAL", message: "Сервер недоступен", details: {} }, { status: 500 });
      }),
    );
    renderApp("/");
    await userEvent.click(await screen.findByRole("button", { name: "Показать ещё" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Следующая страница не загрузилась");
    expect(screen.getAllByRole("article")).toHaveLength(24);

    await userEvent.click(screen.getByRole("button", { name: "Повторить" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(30));
    expect(screen.queryByText(/Следующая страница не загрузилась/)).not.toBeInTheDocument();
  });

  it("вкладка категории пишется в URL", async () => {
    const { router } = renderApp("/");
    await userEvent.click(await screen.findByRole("tab", { name: "YCH" }));
    await waitFor(() => expect(router.state.location.search).toBe("?category=YCH"));
    expect(await screen.findByText(/Найдено \d+ лот/)).toBeInTheDocument();
  });

  it("ошибка API показывается с кнопкой повтора", async () => {
    server.use(
      http.get("*/api/v1/lots", () =>
        HttpResponse.json({ code: "INTERNAL", message: "Сервис временно недоступен", details: {} }, { status: 503 }),
      ),
    );
    renderApp("/");
    expect(await screen.findByText("Каталог не загрузился")).toBeInTheDocument();
    expect(screen.getByText("Сервис временно недоступен")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
  });

  it("пустой результат — пустое состояние", async () => {
    renderApp("/?q=несуществующее");
    expect(await screen.findByText("Лотов пока нет")).toBeInTheDocument();
  });
});

describe("фильтры, сортировка и поиск в URL (FR-CAT-02, FR-CAT-03)", () => {
  it("сортировка пишется в URL, по умолчанию не пишется", async () => {
    const { router } = renderApp("/");
    await screen.findByText("Найдено 30 лотов");
    await userEvent.selectOptions(screen.getByLabelText("Сортировка"), "price_asc");
    await waitFor(() => expect(router.state.location.search).toBe("?sort=price_asc"));
    await userEvent.selectOptions(screen.getByLabelText("Сортировка"), "ending_soon");
    await waitFor(() => expect(router.state.location.search).toBe(""));
  });

  it("фильтры сужают выдачу и сбрасываются одной кнопкой", async () => {
    const { router } = renderApp("/");
    await screen.findByText("Найдено 30 лотов");
    await userEvent.click(screen.getByRole("checkbox", { name: "Есть цена выкупа" }));
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get("has_buyout")).toBe("true"));
    await userEvent.type(screen.getByLabelText("Ставка от"), "2000");
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get("price_from")).toBe("2000"));
    const found = await screen.findByText(/Найдено \d+ лот/);
    await waitFor(() => expect(found.textContent).not.toBe("Найдено 30 лотов"));

    await userEvent.click(screen.getByRole("button", { name: "Сбросить фильтры" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(await screen.findByText("Найдено 30 лотов")).toBeInTheDocument();
  });

  it("фильтры из ссылки восстанавливаются в полях", async () => {
    renderApp("/?price_from=1500&tags=фурри&has_buyout=true&content=sfw");
    expect(await screen.findByLabelText("Ставка от")).toHaveValue("1500");
    expect(screen.getByLabelText("Теги")).toHaveValue("фурри");
    expect(screen.getByRole("checkbox", { name: "Есть цена выкупа" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "SFW" })).toBeChecked();
  });

  it("поиск в шапке обновляет ?q= через 300 мс после ввода", async () => {
    const { router } = renderApp("/");
    await screen.findByText("Найдено 30 лотов");
    await userEvent.type(screen.getByRole("searchbox", { name: "Поиск по лотам и авторам" }), "лиса");
    expect(router.state.location.search).toBe(""); // сразу после ввода — ещё нет
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get("q")).toBe("лиса"));
    await waitFor(() => expect(screen.getAllByRole("article").length).toBeLessThan(24));
  });

  it("поиск с другой страницы ведёт в каталог по Enter", async () => {
    const { router } = renderApp("/artist/author");
    await userEvent.type(await screen.findByRole("searchbox", { name: "Поиск по лотам и авторам" }), "котик{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(new URLSearchParams(router.state.location.search).get("q")).toBe("котик");
  });
});
