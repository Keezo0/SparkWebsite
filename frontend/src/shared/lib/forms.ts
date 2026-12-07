import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { isApiError } from "@/shared/api/errors";

/**
 * Раскладывает ошибку API по полям формы: details.fields (VALIDATION_ERROR) и коды вида USERNAME_TAKEN
 * через `codeToField`. Возвращает текст для общей ошибки формы, если ни одно поле не подошло.
 * `fieldMap` переименовывает поля API в поля формы (например, "payout.yoomoney_wallet" → "wallet").
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  {
    fields,
    codeToField = {},
    fieldMap = {},
  }: { fields: readonly Path<T>[]; codeToField?: Partial<Record<string, Path<T>>>; fieldMap?: Record<string, Path<T>> },
): string | null {
  if (!isApiError(error)) return "Не удалось выполнить запрос. Проверьте соединение и попробуйте ещё раз.";

  const byCode = codeToField[error.code];
  if (byCode) {
    setError(byCode, { type: "server", message: error.message }, { shouldFocus: true });
    return null;
  }

  let matched = false;
  for (const [apiField, message] of Object.entries(error.fieldErrors)) {
    const field = fieldMap[apiField] ?? (fields as readonly string[]).find((f) => f === apiField);
    if (field) {
      setError(field as Path<T>, { type: "server", message }, { shouldFocus: !matched });
      matched = true;
    }
  }
  return matched ? null : error.message;
}
