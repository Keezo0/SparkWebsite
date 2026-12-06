import type { ApiErrorBody, ErrorCode } from "./types";

/** Ошибка API в едином формате { code, message, details }. message можно показывать пользователю. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "NETWORK_ERROR";
  readonly details: Record<string, unknown>;

  constructor(status: number, body: Partial<ApiErrorBody> | undefined) {
    super(body?.message ?? "Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.");
    this.name = "ApiError";
    this.status = status;
    this.code = body?.code ?? (status === 0 ? "NETWORK_ERROR" : "INTERNAL");
    this.details = body?.details ?? {};
  }

  /** Ошибки по полям для форм: details.fields. */
  get fieldErrors(): Record<string, string> {
    const fields = this.details["fields"];
    return fields && typeof fields === "object" ? (fields as Record<string, string>) : {};
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}
