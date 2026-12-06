import { QueryClient } from "@tanstack/react-query";
import { isApiError } from "@/shared/api/errors";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // 4xx — ответ окончательный, повторять бессмысленно; сеть и 5xx — до 2 повторов.
        retry: (failureCount, error) => !(isApiError(error) && error.status >= 400 && error.status < 500) && failureCount < 2,
      },
    },
  });
}
