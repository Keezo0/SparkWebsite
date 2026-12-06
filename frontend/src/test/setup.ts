import "@testing-library/jest-dom/vitest";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react";
import { resetMockSession } from "@/mocks/handlers";
import { server } from "@/mocks/node";
import { tokenStore } from "@/shared/api/tokenStore";

// В vitest 5 глобальный expect (globals: true) — не тот же объект, что `expect` из "vitest",
// который расширяет "@testing-library/jest-dom/vitest". Регистрируем матчеры и на глобальном.
expect.extend(jestDomMatchers);

// jsdom не умеет прокручивать окно; ScrollRestoration из react-router вызывает scrollTo.
window.scrollTo = () => {};

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockSession(null);
  tokenStore.set(null);
  localStorage.clear();
});
afterAll(() => server.close());
