// Контраст WCAG AA (PLAN.md, Ф7) для пар цветов, которые реально стоят рядом в интерфейсе. Цвета берутся из
// docs/design/tokens.css, поэтому правка токена, ломающая контраст, сразу роняет тест.
import css from "../../../../docs/design/tokens.css?raw";

function colors(block: RegExp): Record<string, string> {
  const body = css.match(block)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/--color-([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
}
const light = colors(/:root\s*{([\s\S]*?)\n}/);
const dark = { ...light, ...colors(/\.dark\s*{([\s\S]*?)\n}/) };

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const BACKGROUNDS = ["bg", "surface", "surface-muted"];
/** Текст 4,5:1: основной и приглушённый текст, ссылки, ошибки, успех — на всех фонах страницы. */
const TEXT: [string, string[]][] = [
  ["text", [...BACKGROUNDS, "warning-bg"]],
  ["text-muted", [...BACKGROUNDS, "warning-bg"]],
  ["primary", BACKGROUNDS], // на warning-bg ссылки — цветом text (FileLink tone="text")
  ["danger", [...BACKGROUNDS, "warning-bg"]],
  ["success", ["bg", "surface"]],
  ["text-on-primary", ["primary", "primary-hover"]],
];

describe.each([
  ["светлая тема", light, "primary"], // фокус в светлой теме — primary (src/index.css)
  ["тёмная тема", dark, "focus"],
] as const)("контраст AA: %s", (_, theme, focusToken) => {
  it.each(TEXT.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))("текст %s на %s — не меньше 4,5:1", (fg, bg) => {
    expect(contrast(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(BACKGROUNDS)("обводка фокуса на %s — не меньше 3:1", (bg) => {
    expect(contrast(theme[focusToken]!, theme[bg]!)).toBeGreaterThanOrEqual(3);
  });

  it("отмеченный чекбокс и радиокнопка (accent) на карточке — не меньше 3:1", () => {
    expect(contrast(theme.accent!, theme.surface!)).toBeGreaterThanOrEqual(3);
  });
});
