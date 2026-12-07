// «Что будет после победы» на странице лота (FR-LOT-04): шаги заказа по категории —
// бриф и этапы фиксированы (SPEC 2, п. 6; FR-ORD-02, FR-ORD-04, FR-ORD-06).
import type { LotCategory, TosVersion } from "@/shared/api/types";
import { plural } from "@/shared/lib/format";

export function afterWinSteps(category: LotCategory, tos: Pick<TosVersion, "revisions_per_stage" | "turnaround_days"> | null): string[] {
  const pay = "Оплата в течение 24 часов — деньги удерживаются ЮKassa до принятия результата.";
  const revisions = tos
    ? `правки по ToS — ${tos.revisions_per_stage} на этап`
    : "правки — по условиям Автора";
  const term = tos ? ` Срок — до ${tos.turnaround_days} ${plural(tos.turnaround_days, ["дня", "дней", "дней"])} с оплаты.` : "";

  switch (category) {
    case "ADOPT":
      return [
        pay,
        `Автор передаёт файлы персонажа — этап «Передача».${term}`,
        "Вы подтверждаете получение → Автор получает оплату. Правки для адопта не предусмотрены.",
      ];
    case "YCH":
      return [
        pay,
        "Бриф: описание и референс персонажа — для YCH он обязателен.",
        `Этапы: Скетч → Финал, ${revisions}.${term}`,
        "Вы утверждаете финал → Автор получает оплату.",
      ];
    case "COMMISSION":
      return [
        pay,
        "Бриф: описание, до 5 референсов и пожелания по срокам.",
        `Этапы: Скетч → Цвет → Финал, ${revisions}.${term}`,
        "Вы утверждаете финал → Автор получает оплату.",
      ];
  }
}
