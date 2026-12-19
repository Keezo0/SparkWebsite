// Форма лота (экран 10, FR-LOT-01/02). Черновик сохраняется неполным — нужны только категория и название;
// для отправки на модерацию лот должен быть заполнен целиком. Окончательно проверяет сервер.
import { z } from "zod";
import type { FileRef, LotCategory, LotDetail, LotInput } from "@/shared/api/types";
import { rublesToKopecks } from "@/shared/lib/format";
import { parseTags } from "@/shared/lib/tags";

export { parseTags };

export const MIN_DURATION_MS = 60 * 60_000; // 1 час
export const MAX_DURATION_MS = 14 * 24 * 60 * 60_000; // 14 суток
export const MAX_PREVIEWS = 6;
export const MAX_TAGS = 10;

export interface LotFormValues {
  category: LotCategory | "";
  title: string;
  description: string;
  previews: FileRef[];
  tags: string;
  is_nsfw: boolean;
  starting_bid: string;
  min_step: string;
  buyout_price: string;
  /** datetime-local: «2026-11-26T12:00» в часовом поясе пользователя. */
  starts_at: string;
  ends_at: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Date → значение для <input type="datetime-local">. */
export function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Значение datetime-local → ISO (UTC). Пустое или битое — null. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}


const kopecksToInput = (k: number | null | undefined) => (k ? String(k / 100) : "");

/** Новый лот: старт — через час (с округлением до часа), торги двое суток, шаг 100 ₽. */
export function emptyLotForm(now = new Date()): LotFormValues {
  const start = new Date(now);
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 2);
  const end = new Date(start.getTime() + 2 * 24 * 60 * 60_000);
  return {
    category: "",
    title: "",
    description: "",
    previews: [],
    tags: "",
    is_nsfw: false,
    starting_bid: "",
    min_step: "100",
    buyout_price: "",
    starts_at: toLocalInput(start),
    ends_at: toLocalInput(end),
  };
}

/** Лот с сервера → значения формы (исправление черновика или отклонённого лота). */
export function lotToForm(lot: LotDetail): LotFormValues {
  const ids = lot.preview_file_ids ?? [];
  return {
    category: lot.category,
    title: lot.title,
    description: lot.description,
    previews: lot.previews.map((url, i) => ({
      id: ids[i] ?? url,
      url,
      content_type: "image/*",
      size: 0,
      visibility: "PUBLIC",
      original_name: `Превью ${i + 1}`,
    })),
    tags: lot.tags.join(", "),
    is_nsfw: lot.is_nsfw,
    starting_bid: kopecksToInput(lot.starting_bid),
    min_step: kopecksToInput(lot.min_step),
    buyout_price: kopecksToInput(lot.buyout_price),
    starts_at: toLocalInput(new Date(lot.starts_at)),
    ends_at: toLocalInput(new Date(lot.ends_at)),
  };
}

/** Значения формы → тело POST /lots и PATCH /lots/{id}. Пустые суммы не отправляются. */
export function formToLotInput(v: LotFormValues): LotInput {
  const money = (s: string) => (s.trim() ? (rublesToKopecks(s) ?? undefined) : undefined);
  const buyout = money(v.buyout_price);
  return {
    category: v.category as LotCategory,
    title: v.title.trim(),
    description: v.description,
    preview_file_ids: v.previews.map((p) => p.id),
    tags: parseTags(v.tags),
    is_nsfw: v.is_nsfw,
    starting_bid: money(v.starting_bid),
    min_step: money(v.min_step),
    buyout_price: buyout ?? null,
    starts_at: localInputToIso(v.starts_at) ?? undefined,
    ends_at: localInputToIso(v.ends_at) ?? undefined,
  };
}

const moneyField = z.string().refine((s) => !s.trim() || (rublesToKopecks(s) ?? 0) > 0, "Введите сумму в рублях, например 1500");

const base = z.object({
  category: z.enum(["ADOPT", "YCH", "COMMISSION", ""]),
  title: z.string(),
  description: z.string().max(3000, "Не больше 3000 символов"),
  previews: z.array(z.custom<FileRef>()).max(MAX_PREVIEWS, `Не больше ${MAX_PREVIEWS} превью`),
  tags: z.string(),
  is_nsfw: z.boolean(),
  starting_bid: moneyField,
  min_step: moneyField,
  buyout_price: moneyField,
  starts_at: z.string(),
  ends_at: z.string(),
});

type Ctx = z.RefinementCtx;
const issue = (ctx: Ctx, path: keyof LotFormValues, message: string) => ctx.addIssue({ code: "custom", path: [path], message });

/** Проверки, общие для черновика и отправки: то, что введено, должно быть корректным. */
function checkEntered(v: LotFormValues, ctx: Ctx) {
  if (!v.category) issue(ctx, "category", "Выберите категорию");
  if (!v.title.trim()) issue(ctx, "title", "Введите название");
  else if (v.title.trim().length > 100) issue(ctx, "title", "Не больше 100 символов");

  const tags = parseTags(v.tags);
  if (tags.length > MAX_TAGS) issue(ctx, "tags", `Не больше ${MAX_TAGS} тегов`);
  else if (tags.some((t) => t.length > 30)) issue(ctx, "tags", "Тег — не длиннее 30 символов");

  const start = rublesToKopecks(v.starting_bid);
  const buyout = rublesToKopecks(v.buyout_price);
  if (start && buyout && buyout <= start) issue(ctx, "buyout_price", "Цена выкупа должна быть больше стартовой ставки");

  const from = localInputToIso(v.starts_at);
  const to = localInputToIso(v.ends_at);
  if (from && to) {
    const duration = Date.parse(to) - Date.parse(from);
    if (duration < MIN_DURATION_MS || duration > MAX_DURATION_MS) issue(ctx, "ends_at", "Торги длятся от 1 часа до 14 суток");
  }
}

/** Сохранение черновика: только категория и название плюс корректность введённого. */
export const draftSchema = base.superRefine(checkEntered);

/** Отправка на модерацию: лот заполнен полностью (FR-LOT-01, FR-LOT-02). */
export const submitSchema = base.superRefine((v, ctx) => {
  checkEntered(v, ctx);
  if (!v.description.trim()) {
    issue(ctx, "description", v.category === "ADOPT" ? "Опишите персонажа и что входит в передачу" : "Опишите, что входит в работу и чего вы не рисуете");
  }
  if (v.previews.length < 1) issue(ctx, "previews", "Добавьте хотя бы одно превью");
  if (!v.starting_bid.trim()) issue(ctx, "starting_bid", "Укажите стартовую ставку");
  if (!v.min_step.trim()) issue(ctx, "min_step", "Укажите минимальный шаг");
  if (!localInputToIso(v.starts_at)) issue(ctx, "starts_at", "Укажите начало торгов");
  if (!localInputToIso(v.ends_at)) issue(ctx, "ends_at", "Укажите окончание торгов");
});
