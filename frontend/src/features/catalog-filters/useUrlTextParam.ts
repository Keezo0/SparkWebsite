import { useState } from "react";
import { useSearchParams } from "react-router";
import { useDebouncedCallback } from "@/shared/lib/useDebouncedCallback";
import { withParam } from "./catalogParams";

export const SEARCH_DELAY_MS = 300; // FR-CAT-03

/**
 * Текстовое поле, связанное с параметром адреса. Поле отвечает на каждое нажатие, а адрес (и запрос
 * к API) меняется через 300 мс после последнего ввода. Адрес заменяется, а не добавляется в историю,
 * чтобы «назад» не перебирал буквы. Если адрес поменялся снаружи (сброс фильтров, «назад»), поле
 * подхватывает новое значение.
 */
export function useUrlTextParam(key: string, delay = SEARCH_DELAY_MS) {
  const [params, setParams] = useSearchParams();
  const urlValue = params.get(key) ?? "";
  const [local, setLocal] = useState(urlValue);
  const [seen, setSeen] = useState(urlValue);

  const commit = useDebouncedCallback((value: string) => {
    setParams((prev) => withParam(prev, key, value.trim() === "" ? null : value), { replace: true });
  }, delay);

  if (urlValue !== seen) {
    // Производное состояние во время рендера — без лишнего прохода эффекта. Отложенный ввод забываем:
    // иначе «Сбросить фильтры» сразу после набора через 300 мс вернул бы набранное значение обратно.
    commit.cancel();
    setSeen(urlValue);
    setLocal(urlValue);
  }

  return {
    value: local,
    onChange: (value: string) => {
      setLocal(value);
      commit.call(value);
    },
    /** Применить сразу (Enter). */
    flush: () => commit.flush(),
  };
}
