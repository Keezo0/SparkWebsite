import type { TosVersion } from "@/shared/api/types";
import { formatDate } from "@/shared/lib/format";

/** «Версия 3 от 17.11.2026». */
export function tosVersionLabel(tos: Pick<TosVersion, "version" | "created_at">): string {
  return `Версия ${tos.version} от ${formatDate(tos.created_at)}`;
}
