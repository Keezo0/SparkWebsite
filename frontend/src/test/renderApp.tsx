import { render } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { AppProviders } from "@/app/providers/AppProviders";
import { createQueryClient } from "@/app/providers/queryClient";
import { routeObjects } from "@/app/router/router";
import type { MockRole } from "@/mocks/data";
import { resetMockSession } from "@/mocks/handlers";

/** Рендерит всё приложение на адресе `path`. role — кем вошёл пользователь в моках. */
export function renderApp(path: string, role: MockRole | null = null) {
  resetMockSession(role);
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const utils = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...utils, router, queryClient };
}
