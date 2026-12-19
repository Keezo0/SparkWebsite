import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const user = (email: string) => db.users.find((u) => u.email === email)!;

describe("условия ToS (FR-PROF-04, экран 13)", () => {
  it("первая версия: проверка полей и сохранение открывает отправку лотов", async () => {
    renderApp("/dashboard/tos", "client");
    expect(await screen.findByText("Без ToS лот не отправить на модерацию")).toBeInTheDocument();
    expect(screen.getByLabelText("Правок на этап")).toHaveValue("3"); // по умолчанию 3

    await userEvent.type(screen.getByLabelText("Срок выполнения, дней"), "120");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить как версию 1" }));
    expect(await screen.findByText("Целое число дней от 1 до 90")).toBeInTheDocument();
    expect(screen.getByText("Опишите условия: что рисуете и не рисуете, порядок работы")).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Срок выполнения, дней"));
    await userEvent.type(screen.getByLabelText("Срок выполнения, дней"), "21");
    await userEvent.type(screen.getByLabelText("Текст условий"), "Рисую чиби. Не рисую реализм.");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить как версию 1" }));
    expect(await screen.findByText("Сохранена версия 1")).toBeInTheDocument();
    expect(user("user@spark.test").has_tos).toBe(true);
    expect(await screen.findByText("текущая версия 1")).toBeInTheDocument();
    const history = screen.getAllByRole("table", { name: "История версий ToS" })[0]!;
    expect(within(history).getByText("21 день")).toBeInTheDocument();
  });

  it("новая версия не меняет прежние; без изменений сохранять нечего", async () => {
    renderApp("/dashboard/tos", "author");
    const save = await screen.findByRole("button", { name: "Сохранить как версию 4" });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Измените условия, чтобы сохранить новую версию")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Права на работу"), "Коммерческое использование");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить как версию 4" }));
    expect(await screen.findByText("Сохранена версия 4")).toBeInTheDocument();
    const versions = db.tos[user("author@spark.test").id]!;
    expect(versions.map((v) => [v.version, v.rights])).toEqual([
      [4, "COMMERCIAL"],
      [3, "PERSONAL"],
      [2, "PERSONAL"],
      [1, "PERSONAL"],
    ]);
  });
});
