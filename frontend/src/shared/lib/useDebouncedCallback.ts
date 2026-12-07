import { useCallback, useEffect, useMemo, useRef } from "react";

/**
 * Откладывает вызов fn на delay мс после последнего обращения (поиск — 300 мс, FR-CAT-03).
 * `call` — отложенный вызов, `flush` — выполнить отложенное сразу (например, по Enter),
 * `cancel` — забыть. Незавершённый вызов отменяется при размонтировании.
 */
export function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => void, delay: number) {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<A | null>(null);

  const run = useCallback(() => {
    timer.current = undefined;
    const args = pending.current;
    pending.current = null;
    if (args) fnRef.current(...args);
  }, []);

  const call = useCallback(
    (...args: A) => {
      pending.current = args;
      clearTimeout(timer.current);
      timer.current = setTimeout(run, delay);
    },
    [delay, run],
  );

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    run();
  }, [run]);

  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    pending.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);
  return useMemo(() => ({ call, flush, cancel }), [call, flush, cancel]);
}
