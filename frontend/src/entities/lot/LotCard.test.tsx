import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { LotCard as LotCardData } from "@/shared/api/types";
import { LotCard } from "./LotCard";

const lot = (over: Partial<LotCardData> = {}): LotCardData => ({
  id: "lot-1",
  title: "Лесной дух",
  category: "ADOPT",
  status: "ACTIVE",
  preview_url: null,
  artist: { id: "a", username: "author", display_name: "Автор", avatar_url: null },
  is_nsfw: false,
  starting_bid: 50000,
  current_bid: 120000,
  buyout_price: 300000,
  bids_count: 4,
  starts_at: new Date(Date.now() - 3600_000).toISOString(),
  ends_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
  ...over,
});

const renderCard = (data: LotCardData) =>
  render(
    <MemoryRouter>
      <LotCard lot={data} />
    </MemoryRouter>,
  );

const text = (el: HTMLElement) => el.textContent?.replace(/\s/g, " ");

describe("LotCard", () => {
  it("показывает название-ссылку, автора, ставку и выкуп", () => {
    renderCard(lot());
    expect(screen.getByRole("link", { name: "Лесной дух" })).toHaveAttribute("href", "/lot/lot-1");
    expect(screen.getByText("@author")).toBeInTheDocument();
    expect(text(screen.getByText(/Текущая ставка/).parentElement!)).toContain("1 200 ₽");
    expect(text(screen.getByText(/выкуп/))).toBe("выкуп 3 000 ₽");
  });

  it("без ставок показывает стартовую ставку, без выкупа — не показывает выкуп", () => {
    renderCard(lot({ current_bid: null, buyout_price: null }));
    expect(text(screen.getByText(/Стартовая ставка/).parentElement!)).toContain("500 ₽");
    expect(screen.queryByText(/выкуп/)).not.toBeInTheDocument();
  });

  it("таймер primary, а меньше 3 минут — danger (FR-AUC-07)", () => {
    const { unmount } = renderCard(lot());
    expect(screen.getByText(/Осталось/)).toHaveClass("text-primary");
    unmount();
    renderCard(lot({ ends_at: new Date(Date.now() + 120_000).toISOString() }));
    expect(screen.getByText(/Осталось/)).toHaveClass("text-danger");
  });

  it("запланированный лот показывает время до старта", () => {
    renderCard(lot({ status: "SCHEDULED", starts_at: new Date(Date.now() + 3600_000).toISOString() }));
    expect(screen.getByText(/Старт через/)).toBeInTheDocument();
  });
});
