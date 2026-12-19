import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "@/mocks/data";
import { renderApp } from "@/test/renderApp";

const authorWorks = () => db.portfolio[db.roles.author]!;

describe("портфолио (FR-PROF-02, экран 12)", () => {
  it("добавляет работу: изображение, название, теги, NSFW", async () => {
    renderApp("/dashboard/portfolio", "author");
    await userEvent.click(await screen.findByRole("button", { name: "Добавить работу" }));
    const dialog = await screen.findByRole("dialog", { name: "Добавить работу" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Добавить" }));
    expect(await within(dialog).findByText("Загрузите изображение")).toBeInTheDocument();
    expect(within(dialog).getByText("Введите название")).toBeInTheDocument();

    await userEvent.upload(
      within(dialog).getByLabelText("Изображение", { selector: "input" }),
      new File(["x"], "fox.webp", { type: "image/webp" }),
    );
    await within(dialog).findByRole("img", { name: "fox.webp" });
    await userEvent.type(within(dialog).getByLabelText("Название работы"), "Рыжий лис");
    await userEvent.type(within(dialog).getByLabelText("Теги"), "лиса, Осень");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "NSFW" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Добавить" }));

    expect(await screen.findByText("Работа добавлена")).toBeInTheDocument();
    expect(authorWorks()[0]).toMatchObject({ title: "Рыжий лис", tags: ["лиса", "осень"], is_nsfw: true });
    expect(await screen.findByRole("heading", { name: "Рыжий лис" })).toBeInTheDocument();
  });

  it("неподходящий файл не загружается", async () => {
    renderApp("/dashboard/portfolio", "author");
    await userEvent.click(await screen.findByRole("button", { name: "Добавить работу" }));
    const dialog = await screen.findByRole("dialog", { name: "Добавить работу" });
    await userEvent.upload(
      within(dialog).getByLabelText("Изображение", { selector: "input" }),
      new File(["x"], "notes.pdf", { type: "application/pdf" }),
      { applyAccept: false },
    );
    expect(await within(dialog).findByText("«notes.pdf»: Подходят только изображения JPG, PNG или WebP")).toBeInTheDocument();
  });

  it("изменяет и удаляет работу", async () => {
    renderApp("/dashboard/portfolio", "author");
    await userEvent.click(await screen.findByRole("button", { name: "Изменить «Лесной дух»" }));
    const dialog = await screen.findByRole("dialog", { name: "Изменить работу" });
    const title = within(dialog).getByLabelText("Название работы");
    await userEvent.clear(title);
    await userEvent.type(title, "Лесной дух (2025)");
    await userEvent.click(within(dialog).getByRole("button", { name: "Сохранить" }));
    expect(await screen.findByText("Работа сохранена")).toBeInTheDocument();
    expect(authorWorks()[0]!.title).toBe("Лесной дух (2025)");

    const before = authorWorks().length;
    await userEvent.click(await screen.findByRole("button", { name: "Удалить «Лесной дух (2025)»" }));
    const confirm = await screen.findByRole("dialog", { name: "Удалить работу «Лесной дух (2025)»?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Удалить" }));
    expect(await screen.findByText("Работа удалена")).toBeInTheDocument();
    await waitFor(() => expect(authorWorks()).toHaveLength(before - 1));
  });
});
