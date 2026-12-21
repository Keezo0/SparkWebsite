import { safeNext } from "./safeNext";

describe("safeNext — возврат после входа только внутрь сайта", () => {
  it("пропускает внутренние пути вместе с параметрами и якорем", () => {
    expect(safeNext("/orders/42?payment=return#review")).toBe("/orders/42?payment=return#review");
  });

  it.each([
    ["пусто", null],
    ["чужой сайт", "https://evil.example"],
    ["протокол-относительный адрес", "//evil.example"],
    ["обратная косая черта", "/\\evil.example"],
    ["табуляция внутри", "/\t/evil.example"],
    ["javascript:", "javascript:alert(1)"],
  ])("уводит в каталог: %s", (_, next) => {
    expect(safeNext(next)).toBe("/");
  });
});
