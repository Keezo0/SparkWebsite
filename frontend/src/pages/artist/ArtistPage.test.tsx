import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "@/test/renderApp";

describe("публичный профиль Автора (FR-PROF-02, FR-PROF-03)", () => {
  it("шапка, портфолио и превью отзывов", async () => {
    renderApp("/artist/author");
    expect(await screen.findByRole("heading", { level: 1, name: "Имя автора" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Портфолио" })).toHaveAttribute("aria-selected", "true");
    const works = await screen.findByRole("list", { name: "Работы" });
    expect(within(works).getAllByRole("listitem").length).toBeGreaterThan(0);
    // NSFW-работы скрыты, пока не подтверждён возраст.
    expect(within(works).getAllByRole("button", { name: /^Показать NSFW/ }).length).toBeGreaterThan(0);
  });

  it("вкладки пишутся в URL", async () => {
    const { router } = renderApp("/artist/author");
    await userEvent.click(await screen.findByRole("tab", { name: "ToS" }));
    await waitFor(() => expect(router.state.location.search).toBe("?tab=tos"));
    expect(await screen.findByRole("heading", { name: "Условия работы (ToS)" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "Лоты" }));
    await waitFor(() => expect(router.state.location.search).toBe("?tab=lots"));
    expect((await screen.findAllByRole("article")).length).toBeGreaterThan(0);
  });

  it("вкладка отзывов по ссылке", async () => {
    renderApp("/artist/author?tab=reviews");
    expect(await screen.findByRole("tab", { name: "Отзывы" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findAllByText(/YCH|Адопт|Коммишен/)).not.toHaveLength(0);
  });

  it("NSFW открывается после подтверждения 18+ один раз", async () => {
    renderApp("/artist/author");
    const works = await screen.findByRole("list", { name: "Работы" });
    const hidden = within(works).getAllByRole("button", { name: /^Показать NSFW/ });
    await userEvent.click(hidden[0]!);
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Вам есть 18 лет?" })).getByRole("button", { name: "Мне есть 18" }));
    await waitFor(() => expect(within(works).getAllByRole("button", { name: /^Показать NSFW/ })).toHaveLength(hidden.length - 1));
    // Второй раз возраст не спрашиваем.
    await userEvent.click(within(works).getAllByRole("button", { name: /^Показать NSFW/ })[0]!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("неизвестный username — «Автор не найден»", async () => {
    renderApp("/artist/nobody_here");
    expect(await screen.findByRole("heading", { name: "Автор не найден" })).toBeInTheDocument();
  });
});
