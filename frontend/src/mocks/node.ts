import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/** Сервер моков для Vitest: те же обработчики, что и в браузере. */
export const server = setupServer(...handlers);
