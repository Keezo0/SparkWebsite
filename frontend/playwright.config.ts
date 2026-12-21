// Сквозные тесты (PLAN.md, Ф7): приложение на моках MSW в настоящем браузере.
// Браузер — установленный Chrome (PW_CHANNEL=msedge — Edge; PW_CHANNEL=chromium — после `npx playwright install chromium`).
import { defineConfig, devices } from "@playwright/test";

const PORT = 5174;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL ?? "chrome",
    locale: "ru-RU",
    timezoneId: "Europe/Moscow",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL ?? "chrome" } },
    // Минимальная ширина из AGENTS.md — 360 px.
    {
      name: "mobile-360",
      use: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, channel: process.env.PW_CHANNEL ?? "chrome" },
      testMatch: /responsive\.spec\.ts/,
    },
  ],
  webServer: {
    // Моки включены: бэкенда для сквозного теста не нужно (VITE_API_MOCKS по умолчанию true).
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
