import type { TosVersion } from "@/shared/api/types";
import { TOS_RIGHTS_LABEL } from "@/shared/config/labels";
import { cn } from "@/shared/lib/cn";
import { plural } from "@/shared/lib/format";

/** Параметры ToS (FR-PROF-04): срок, лимит правок, права — краткие тезисы для модалки и профиля. */
export function TosTheses({ tos, className }: { tos: TosVersion; className?: string }) {
  const items: [string, string][] = [
    ["Срок выполнения", `до ${tos.turnaround_days} ${plural(tos.turnaround_days, ["дня", "дней", "дней"])} с момента оплаты`],
    ["Правки", `${tos.revisions_per_stage} ${plural(tos.revisions_per_stage, ["правка", "правки", "правок"])} на этап`],
    ["Права на работу", TOS_RIGHTS_LABEL[tos.rights]],
  ];
  return (
    <dl className={cn("grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]", className)}>
      {items.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-text-muted">{term}</dt>
          <dd className="font-medium text-text">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Полный текст ToS с сохранёнными переносами строк. */
export function TosText({ tos, className }: { tos: TosVersion; className?: string }) {
  return <div className={cn("whitespace-pre-line text-base text-text", className)}>{tos.text}</div>;
}
