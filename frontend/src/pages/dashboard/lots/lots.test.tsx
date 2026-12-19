import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const lotByTitle = (title: string) => db.lots.find((l) => l.title === title)!;
const png = (name = "preview.png") => new File(["png"], name, { type: "image/png" });

describe("мои лоты (FR-LOT-03, экран 09)", () => {
  it("показывает лоты Автора со статусами и причину отказа", async () => {
    renderApp("/dashboard/lots", "author");
    const table = (await screen.findAllByRole("table", { name: "Мои лоты" }))[0]!;
    expect(within(table).getByRole("link", { name: "Ночная лиса II" })).toBeInTheDocument();
    expect(within(table).getByText("ждёт модератора")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: "Отклонены" }));
    expect(await screen.findByText("«Чиби-скетч: эмоции» отклонён Модератором")).toBeInTheDocument();
    expect(screen.getByText(/Превью не являются работами автора/)).toBeInTheDocument();
  });

  it("вкладка «Идут» — только запланированные и идущие торги, вкладка в URL", async () => {
    const { router } = renderApp("/dashboard/lots", "author");
    await userEvent.click(await screen.findByRole("tab", { name: "Идут" }));
    expect(router.state.location.search).toBe("?tab=live");
    const table = (await screen.findAllByRole("table", { name: "Мои лоты" }))[0]!;
    await waitFor(() => expect(within(table).queryByText("Ночная лиса II")).not.toBeInTheDocument());
    expect(within(table).getAllByText(/^(Идёт|Запланирован)$/).length).toBeGreaterThan(0);
  });

  it("лот без ставок отменяется после подтверждения", async () => {
    renderApp("/dashboard/lots?tab=live", "author");
    const table = (await screen.findAllByRole("table", { name: "Мои лоты" }))[0]!;
    // «Портрет по пояс» идёт без ставок — его можно отменить; у лотов со ставками кнопки нет.
    await userEvent.click(within(table).getByRole("button", { name: "Отменить лот «Портрет по пояс»" }));
    const dialog = await screen.findByRole("dialog", { name: "Отменить лот «Портрет по пояс»?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Отменить лот" }));
    expect(await screen.findByText("Лот отменён")).toBeInTheDocument();
    expect(lotByTitle("Портрет по пояс").status).toBe("CANCELLED");
    expect(within(table).queryByRole("button", { name: "Отменить лот «Лесной дух»" })).not.toBeInTheDocument();
  });

  it("без ToS и способа выплат черновик не отправить — кнопка объясняет почему (FR-AUTH-03)", async () => {
    renderApp("/dashboard/lots/new", "client");
    expect(await screen.findByText("Перед отправкой заполните ToS и привяжите способ выплат")).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Отправить на модерацию" });
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Сначала заполните ToS")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Заполнить ToS" })).toHaveAttribute("href", "/dashboard/tos");
  });
});

describe("создание лота (FR-LOT-01, экран 10)", () => {
  it("черновик сохраняется с одной категорией и названием", async () => {
    const { router } = renderApp("/dashboard/lots/new", "author");
    await userEvent.click(await screen.findByRole("button", { name: "Сохранить черновик" }));
    expect(await screen.findByText("Выберите категорию")).toBeInTheDocument();
    expect(screen.getByText("Введите название")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: "Адопт" }));
    await userEvent.type(screen.getByLabelText("Название"), "Лунный кот");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить черновик" }));
    expect(await screen.findByText("Черновик сохранён")).toBeInTheDocument();
    const lot = lotByTitle("Лунный кот");
    expect(lot).toMatchObject({ status: "DRAFT", category: "ADOPT" });
    await waitFor(() => expect(router.state.location.pathname).toBe(`/dashboard/lots/${lot.id}/edit`));
  });

  it("для модерации нужен полный лот; заполненный уходит на проверку", async () => {
    const { router } = renderApp("/dashboard/lots/new", "author");
    await userEvent.click(await screen.findByRole("radio", { name: "YCH" }));
    await userEvent.type(screen.getByLabelText("Название"), "YCH: зимний лес");
    await userEvent.click(screen.getByRole("button", { name: "Отправить на модерацию" }));
    expect(await screen.findByText("Опишите, что входит в работу и чего вы не рисуете")).toBeInTheDocument();
    expect(screen.getByText("Добавьте хотя бы одно превью")).toBeInTheDocument();
    expect(screen.getByText("Укажите стартовую ставку")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Описание"), "Один персонаж, простой фон. Не рисую меха.");
    await userEvent.upload(screen.getByLabelText("Превью (1–6 изображений)", { selector: "input" }), png());
    expect(await screen.findByRole("img", { name: "preview.png" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Стартовая ставка, ₽"), "500");
    await userEvent.type(screen.getByLabelText("Цена выкупа, ₽"), "400");
    await userEvent.click(screen.getByRole("button", { name: "Отправить на модерацию" }));
    expect(await screen.findByText("Цена выкупа должна быть больше стартовой ставки")).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Цена выкупа, ₽"));
    await userEvent.type(screen.getByLabelText("Цена выкупа, ₽"), "3000");
    await userEvent.click(screen.getByRole("button", { name: "Отправить на модерацию" }));
    expect(await screen.findByText("Лот отправлен на модерацию")).toBeInTheDocument();
    expect(lotByTitle("YCH: зимний лес")).toMatchObject({
      status: "PENDING_REVIEW",
      starting_bid: 50000,
      min_step: 10000,
      buyout_price: 300000,
    });
    await waitFor(() => expect(router.state.location.search).toBe("?tab=review"));
  });

  it("отклонённый лот показывает причину и после исправления снова уходит на проверку", async () => {
    renderApp(`/dashboard/lots/${lotByTitle("Чиби-скетч: эмоции").id}/edit`, "author");
    expect(await screen.findByText("Лот отклонён Модератором")).toBeInTheDocument();
    expect(screen.getByLabelText("Название")).toHaveValue("Чиби-скетч: эмоции");
    // Отклонён за чужие превью — Автор загружает свою работу и отправляет снова.
    await userEvent.upload(screen.getByLabelText("Превью (1–6 изображений)", { selector: "input" }), png("my-art.png"));
    expect(await screen.findByRole("img", { name: "my-art.png" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Отправить на модерацию" }));
    expect(await screen.findByText("Лот отправлен на модерацию")).toBeInTheDocument();
    expect(lotByTitle("Чиби-скетч: эмоции")).toMatchObject({ status: "PENDING_REVIEW", rejection_reason: null });
  });

  it("одобренный лот не редактируется", async () => {
    renderApp(`/dashboard/lots/${lotByTitle("Лесной дух").id}/edit`, "author");
    expect(await screen.findByText("Лот уже отправлен — изменить его нельзя")).toBeInTheDocument();
  });
});
