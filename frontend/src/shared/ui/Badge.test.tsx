import { render, screen } from "@testing-library/react";
import { CategoryBadge } from "./Badge";

describe("CategoryBadge", () => {
  it.each([
    ["ADOPT", "Адопт", "bg-cat-adopt-bg"],
    ["YCH", "YCH", "bg-cat-ych-bg"],
    ["COMMISSION", "Коммишен", "border-cat-commission-border"],
  ] as const)("%s → «%s» с цветом категории", (category, label, cls) => {
    render(<CategoryBadge category={category} />);
    expect(screen.getByText(label)).toHaveClass(cls);
  });
});
