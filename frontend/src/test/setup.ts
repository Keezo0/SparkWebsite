import "@testing-library/jest-dom/vitest";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, configure } from "@testing-library/react";
import { resetAgeConfirmation } from "@/features/nsfw/ageConfirmation";
import { resetMockSession } from "@/mocks/handlers";
import { server } from "@/mocks/node";
import { tokenStore } from "@/shared/api/tokenStore";

// В vitest 5 глобальный expect (globals: true) — не тот же объект, что `expect` из "vitest",
// который расширяет "@testing-library/jest-dom/vitest". Регистрируем матчеры и на глобальном.
expect.extend(jestDomMatchers);

// Моки отвечают с задержкой 200–400 мс, а под нагрузкой параллельного прогона — дольше: findBy* ждут до 3 с.
configure({ asyncUtilTimeout: 3000 });

// jsdom не умеет прокручивать окно; ScrollRestoration из react-router вызывает scrollTo.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

// Radix (чекбокс и радиокнопки внутри <form>) меряет элементы через ResizeObserver, которого нет в jsdom.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom подменяет FormData и File своими, а fetch и Request остаются из Node (undici): undici не умеет
// читать такие файлы и отправляет пустую часть с именем «blob». Собираем multipart сами: имя, тип и размер
// файла сохраняются, содержимое заполняется нулями — мокам оно не важно, а MSW разбирает тело как в браузере.
function encodeMultipart(form: FormData): { body: Uint8Array; contentType: string } {
  const boundary = `----spark-test-${Math.random().toString(16).slice(2)}`;
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const CRLF = "\r\n";
  form.forEach((value, name) => {
    if (typeof value === "string") {
      const part = `--${boundary}${CRLF}Content-Disposition: form-data; name="${name}"${CRLF}${CRLF}${value}${CRLF}`;
      chunks.push(encoder.encode(part));
    } else {
      const type = value.type || "application/octet-stream";
      const head =
        `--${boundary}${CRLF}Content-Disposition: form-data; name="${name}"; filename="${value.name}"${CRLF}` +
        `Content-Type: ${type}${CRLF}${CRLF}`;
      chunks.push(encoder.encode(head), new Uint8Array(value.size), encoder.encode(CRLF));
    }
  });
  chunks.push(encoder.encode(`--${boundary}--${CRLF}`));
  const body = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

globalThis.Request = class extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    if (init?.body instanceof FormData) {
      const { body, contentType } = encodeMultipart(init.body);
      const headers = new Headers(init.headers);
      headers.set("content-type", contentType);
      super(input, { ...init, body: body as BodyInit, headers });
    } else {
      super(input, init);
    }
  }
};

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetMockSession(null);
  tokenStore.set(null);
  localStorage.clear();
  resetAgeConfirmation();
});
afterAll(() => server.close());
