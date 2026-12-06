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
