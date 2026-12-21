import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockPlaceBid } from "@/mocks/handlers";
import { renderApp } from "@/test/renderApp";

const sp = (s: string | null) => (s ?? "").replace(/\s/g, " ");
// Лот 1 из моков: «YCH: котик в шляпе», ставка 1 200 ₽, шаг 100 ₽, выкуп 3 000 ₽, лидер — Мира.
const LOT = "44444444-4444-4444-8444-000000000001";
const FINISHED_LOT = "44444444-4444-4444-8444-000000000030";
const BOUGHT_OUT_LOT = "44444444-4444-4444-8444-000000000031";
const NSFW_LOT = "44444444-4444-4444-8444-000000000006";

const bidForm = async () => within(await screen.findByRole("form", { name: "Ставка" }));
const priceLine = () => sp(screen.getByText(/Текущая ставка:/).textContent);

async function acceptTos() {
  const form = await bidForm();
  await userEvent.click(form.getByRole("checkbox", { name: "Принимаю ToS автора (версия 3)" }));
  const dialog = await screen.findByRole("dialog", { name: "Условия автора (ToS), версия 3" });
  await userEvent.click(within(dialog).getByRole("button", { name: "Принимаю условия" }));
  await waitFor(() => expect(form.getByRole("checkbox", { name: "ToS автора принята (версия 3)" })).toBeChecked());
  return form;
}

describe("страница лота (FR-LOT-04)", () => {
  it("показывает описание, «что будет после победы» и историю ставок", async () => {
    renderApp(`/lot/${LOT}`);
    expect(await screen.findByRole("heading", { level: 1, name: "YCH: котик в шляпе" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Что будет после победы" })).toBeInTheDocument();
    const history = screen.getByRole("region", { name: "История ставок" });
    expect(await within(history).findAllByRole("row")).toHaveLength(4); // заголовок + 3 ставки
    expect(priceLine()).toContain("1 200 ₽");
    expect(screen.getByText("До окончания")).toBeInTheDocument();
  });

  it("гостю вместо формы — вход с возвратом на лот", async () => {
    renderApp(`/lot/${LOT}`);
    const link = await screen.findByRole("link", { name: "Войти, чтобы сделать ставку" });
    expect(link).toHaveAttribute("href", `/login?next=${encodeURIComponent(`/lot/${LOT}`)}`);
    expect(screen.queryByRole("form", { name: "Ставка" })).not.toBeInTheDocument();
  });

  it("на своём лоте кнопок ставки и выкупа нет (FR-AUTH-06)", async () => {
    renderApp(`/lot/${LOT}`, "author");
    expect(await screen.findByText("Это ваш лот")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Сделать ставку" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Выкупить/ })).not.toBeInTheDocument();
  });

  it("без принятой ToS ставка недоступна и объясняет почему (FR-PROF-05)", async () => {
    renderApp(`/lot/${LOT}`, "client");
    const form = await bidForm();
    const submit = form.getByRole("button", { name: "Сделать ставку" });
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(form.getByText("Примите ToS автора, чтобы сделать ставку.")).toBeInTheDocument();
    expect(form.queryByRole("button", { name: /Выкупить/ })).not.toBeInTheDocument();
  });

  it("ставка после принятия ToS: сбор 5% и тост «Ставка принята»", async () => {
    renderApp(`/lot/${LOT}`, "client");
    const form = await acceptTos();
    const input = form.getByLabelText("Ваша ставка");
    await userEvent.type(input, "1500");
    expect(sp(form.getByText("К оплате при победе").nextElementSibling!.textContent)).toBe("1 575 ₽");

    await userEvent.click(form.getByRole("button", { name: "Сделать ставку" }));
    expect(await screen.findByText("Ставка принята")).toBeInTheDocument();
    await waitFor(() => expect(priceLine()).toContain("1 500 ₽"));
    expect(form.getByText(/Вы лидер торгов — ставить снова не нужно/)).toBeInTheDocument();
  });

  it("ставка меньше минимума не уходит на сервер", async () => {
    renderApp(`/lot/${LOT}`, "client");
    const form = await acceptTos();
    await userEvent.type(form.getByLabelText("Ваша ставка"), "1250");
    await userEvent.click(form.getByRole("button", { name: "Сделать ставку" }));
    expect(sp(form.getByText(/Минимальная ставка/).textContent)).toBe("Минимальная ставка — 1 300 ₽");
    expect(priceLine()).toContain("1 200 ₽");
  });

  it("409 STALE_PRICE: показывает новую цену (FR-AUC-04)", async () => {
    renderApp(`/lot/${LOT}`, "client");
    const form = await acceptTos();
    await userEvent.type(form.getByLabelText("Ваша ставка"), "1300");
    // Пока Клиент думал, другой участник поставил 1 400 ₽.
    expect(mockPlaceBid(LOT, "moderator", 140000)).toBeNull();
    await userEvent.click(form.getByRole("button", { name: "Сделать ставку" }));
    expect(sp((await form.findByText(/Ставку перебили/)).textContent)).toBe(
      "Ставку перебили: сейчас 1 400 ₽. Минимальная ставка — 1 500 ₽.",
    );
    await waitFor(() => expect(priceLine()).toContain("1 400 ₽"));
  });

  it("событие по WebSocket обновляет цену без перезагрузки (FR-AUC-06)", async () => {
    renderApp(`/lot/${LOT}`, "client");
    await bidForm();
    // Дать клиенту подключиться и подписаться на комнату.
    await waitFor(() => expect(mockPlaceBid(LOT, "client", 130000)).toBeNull());
    await waitFor(() => expect(priceLine()).toContain("1 300 ₽"));
  });

  it("выкуп: подтверждение и переход к оформлению (FR-AUC-03)", async () => {
    const { router } = renderApp(`/lot/${LOT}`, "client");
    const form = await acceptTos();
    await userEvent.click(form.getByRole("button", { name: /^Выкупить за 3\s000\s₽$/ }));
    const dialog = await screen.findByRole("dialog", { name: /^Выкупить за 3\s000\s₽\?$/ });
    expect(sp(within(dialog).getByText("Итого").nextElementSibling!.textContent)).toBe("3 150 ₽");
    await userEvent.click(within(dialog).getByRole("button", { name: "Выкупить" }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/checkout\/.+/));
    expect(await screen.findByText("Лот выкуплен")).toBeInTheDocument();
  });

  it("завершённый лот: победителю — оформить заказ", async () => {
    renderApp(`/lot/${FINISHED_LOT}`, "mira");
    expect(await screen.findByRole("link", { name: "Оформить заказ" })).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Ставка" })).not.toBeInTheDocument();
  });

  it("выкупленный лот не принимает ставки", async () => {
    renderApp(`/lot/${BOUGHT_OUT_LOT}`, "mira");
    expect(await screen.findByRole("heading", { level: 1, name: "YCH: кофе на подоконнике" })).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Ставка" })).not.toBeInTheDocument();
  });

  it("NSFW-превью скрыто до подтверждения 18+", async () => {
    renderApp(`/lot/${NSFW_LOT}`, "client");
    await userEvent.click((await screen.findAllByRole("button", { name: /Показать/ }))[0]!);
    const dialog = await screen.findByRole("dialog", { name: "Вам есть 18 лет?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Мне есть 18" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(localStorage.getItem("spark.nsfw.ageConfirmed")).toBeTruthy();
  });

  it("неизвестный лот — «Лот не найден»", async () => {
    renderApp("/lot/44444444-4444-4444-8444-999999999999");
    expect(await screen.findByRole("heading", { name: "Лот не найден" })).toBeInTheDocument();
  });
});

describe("переход между лотами без перезагрузки", () => {
  it("введённая ставка не переезжает на другой лот, уже открытый раньше (лот из кэша, без скелетона)", async () => {
    const OTHER = "44444444-4444-4444-8444-000000000002";
    const { router } = renderApp(`/lot/${OTHER}`, "client");
    expect(await screen.findByRole("heading", { level: 1, name: "Портрет по пояс" })).toBeInTheDocument();
    await router.navigate(`/lot/${LOT}`);
    await screen.findByRole("heading", { level: 1, name: "YCH: котик в шляпе" });
    const form = await bidForm();
    await userEvent.type(form.getByLabelText("Ваша ставка"), "1500");
    expect(form.getByLabelText("Ваша ставка")).toHaveValue("1500");

    await router.navigate(-1);
    expect(await screen.findByRole("heading", { level: 1, name: "Портрет по пояс" })).toBeInTheDocument();
    expect((await bidForm()).getByLabelText("Ваша ставка")).toHaveValue("");
  });
});
