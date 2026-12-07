import { useEffect, useRef } from "react";
import { realtime, type RoomListener } from "./realtimeClient";

/**
 * Подписка компонента на комнату WebSocket на время его жизни. room = null — не подписываться.
 * Колбэки можно передавать новыми на каждом рендере: подписка не пересоздаётся.
 */
export function useRealtimeRoom(room: string | null, listener: RoomListener): void {
  const ref = useRef(listener);
  useEffect(() => {
    ref.current = listener;
  });

  useEffect(() => {
    if (!room) return;
    return realtime.subscribe(room, {
      onEvent: (e) => ref.current.onEvent?.(e),
      onResync: () => ref.current.onResync?.(),
    });
  }, [room]);
}
