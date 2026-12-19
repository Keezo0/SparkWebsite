// Модерация — экраны 14 (лоты) и 16 (споры), только для Модератора. Вкладка хранится в URL
// (?tab=disputes), чтобы ссылка из уведомления «Открыт спор» вела сразу в очередь споров.
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { PageTitle, Tabs, TabsContent, TabsList } from "@/shared/ui";
import { DisputeQueue } from "./DisputeQueue";
import { LotQueue } from "./LotQueue";
import { disputeQueueQuery, lotQueueQuery } from "./queues";

type Tab = "lots" | "disputes";

export function ModerationPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "disputes" ? "disputes" : "lots";
  const lots = useInfiniteQuery(lotQueueQuery());
  const disputes = useInfiniteQuery(disputeQueueQuery());
  const count = (total: number | undefined) => (total === undefined ? "" : ` (${total})`);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Модерация</PageTitle>
      <Tabs
        value={tab}
        onValueChange={(v) => setParams(v === "disputes" ? { tab: "disputes" } : {}, { replace: true })}
        className="flex flex-col gap-6"
      >
        <TabsList
          aria-label="Очереди модерации"
          items={[
            { value: "lots", label: `Лоты${count(lots.data?.pages[0]?.total)}` },
            { value: "disputes", label: `Споры${count(disputes.data?.pages[0]?.total)}` },
          ]}
        />
        <TabsContent value="lots" className="outline-none">
          <LotQueue />
        </TabsContent>
        <TabsContent value="disputes" className="outline-none">
          <DisputeQueue />
        </TabsContent>
      </Tabs>
    </div>
  );
}
