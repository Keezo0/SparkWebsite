import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./Button";

describe("Button", () => {
  it("вызывает onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Сделать ставку</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Сделать ставку" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("неактивная с причиной: остаётся в фокусе, показывает подсказку и не срабатывает", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled disabledReason="Заполните ToS и способ выплат" onClick={onClick}>
        Отправить на модерацию
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Отправить на модерацию" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveAccessibleDescription("Заполните ToS и способ выплат");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("в состоянии загрузки не нажимается", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Сохранить
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Сохранить" });
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
