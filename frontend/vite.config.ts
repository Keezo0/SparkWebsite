/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// Дизайн-токены и пресет Tailwind лежат в ../docs/design — разрешаем Vite читать корень репозитория.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 5173,
    fs: { allow: [".."] },
    // Без моков (VITE_API_MOCKS=false) запросы уходят на локальный api.
    proxy: {
      "/api": { target: "http://localhost:8080", ws: true, changeOrigin: true },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // Тесты страниц проходят весь поток (загрузка файла, оплата) через MSW; при параллельном прогоне
    // всех файлов 5 секунд по умолчанию не хватает.
    testTimeout: 15_000,
  },
});
