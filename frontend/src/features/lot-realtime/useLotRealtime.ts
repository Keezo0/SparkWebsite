// Комната lot:{id} (FR-AUC-06, SPEC 6.4): bid_placed, time_extended, auction_finished, auction_bought_out.
// Событие только сообщает, что лот изменился, — перечитываем лот и историю ставок по REST.
import { useQueryClient } from "@tanstack/react-query";
import { lotKeys } from "@/entities/lot";
import { formatDateTime } from "@/shared/lib/format";
import { useRealtimeRoom } from "@/shared/realtime";
import { useToast } from "@/shared/ui";

export function useLotRealtime(lotId: string | undefined) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useRealtimeRoom(lotId ? `lot:${lotId}` : null, {
    onEvent: (event) => {
      if (!lotId) return;
      void queryClient.invalidateQueries({ queryKey: lotKeys.all(lotId) });
      if (event.type === "time_extended") {
        // Длительность продления задаётся в конфигурации сервера (FR-AUC-02) — показываем новое время, а не «+5 минут».
        const endsAt = typeof event.data?.ends_at === "string" ? event.data.ends_at : null;
        toast({
          title: "Торги продлены",
          description: endsAt ? `Ставка пришла в последние минуты. Новое окончание — ${formatDateTime(endsAt)}.` : undefined,
        });
      }
    },
    // После обрыва события могли потеряться — состояние берём из REST заново.
    onResync: () => {
      if (lotId) void queryClient.invalidateQueries({ queryKey: lotKeys.all(lotId) });
    },
  });
}
