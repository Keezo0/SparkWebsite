import { formatCountdown, formatDateTime, formatRating, formatRelativeDateTime, formatRub, NBSP, plural, rublesToKopecks } from "./format";


describe("formatRub", () => {
  it("форматирует копейки в рубли с пробелами-разделителями", () => {
    expect(formatRub(126000).replace(/\s/g, " ")).toBe("1 260 ₽");
    expect(formatRub(6000).replace(/\s/g, " ")).toBe("60 ₽");
  });
  it("показывает копейки, только если они есть", () => {
    expect(formatRub(126050).replace(/\s/g, " ")).toBe("1 260,5 ₽");
  });
  it("знак рубля не отрывается от числа", () => {
    expect(formatRub(100)).toContain(`${NBSP}₽`);
  });
});

describe("rublesToKopecks", () => {
  it.each([
    ["1300", 130000],
    ["1 300 ₽", 130000],
    ["12,5", 1250],
    ["0.01", 1],
  ])("%s → %i", (input, expected) => {
    expect(rublesToKopecks(input)).toBe(expected);
  });
  it.each(["", "abc", "1.234", "-5"])("«%s» → null", (input) => {
    expect(rublesToKopecks(input)).toBeNull();
  });
});

describe("formatCountdown", () => {
  it("часы, минуты, секунды", () => {
    expect(formatCountdown((2 * 3600 + 14 * 60 + 5) * 1000)).toBe("02:14:05");
  });
  it("больше суток — с днями", () => {
    expect(formatCountdown((3 * 86400 + 60) * 1000)).toBe(`3${NBSP}дн 00:01:00`);
  });
  it("прошедшее время — нули", () => {
    expect(formatCountdown(-5000)).toBe("00:00:00");
  });
});

describe("formatDateTime", () => {
  it("дд.мм чч:мм", () => {
    expect(formatDateTime(new Date(2026, 10, 27, 14, 0))).toBe("27.11 14:00");
  });
});

describe("plural", () => {
  const forms = ["лот", "лота", "лотов"] as const;
  it.each([
    [1, "лот"],
    [2, "лота"],
    [5, "лотов"],
    [11, "лотов"],
    [21, "лот"],
    [128, "лотов"],
  ])("%i %s", (n, expected) => {
    expect(plural(n, forms)).toBe(expected);
  });
});

describe("formatRelativeDateTime", () => {
  const now = new Date(2026, 11, 7, 15, 0);
  it("сегодня и вчера — словами", () => {
    expect(formatRelativeDateTime(new Date(2026, 11, 7, 14, 2), now)).toBe("сегодня 14:02");
    expect(formatRelativeDateTime(new Date(2026, 11, 6, 22, 15), now)).toBe("вчера 22:15");
  });
  it("раньше — датой", () => {
    expect(formatRelativeDateTime(new Date(2026, 10, 25, 9, 30), now)).toBe("25.11 09:30");
  });
});

describe("formatRating", () => {
  it("одна цифра после запятой", () => {
    expect(formatRating(4.833)).toBe("4,8");
    expect(formatRating(5)).toBe("5,0");
  });
});
