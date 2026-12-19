// Изменяемая «база» моков: пользователи, лоты со ставками, ToS, портфолио, отзывы, файлы, заказы, споры,
// уведомления. Обработчики MSW (handlers.ts) читают и меняют её так же, как это будет делать сервер.
// Типы — из openapi.yaml, так что моки ломаются вместе с контрактом.
// resetMockDb() возвращает исходное состояние (вызывается перед каждым тестом).
import type {
  FileRef,
  LotCategory,
  LotStatus,
  Me,
  Notification,
  OrderCancelReason,
  OrderStatus,
  StageStatus,
  TosVersion,
  UserPublic,
} from "@/shared/api/types";
import type { components } from "@/shared/api/schema";

type S = components["schemas"];

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const iso = (ms: number) => new Date(ms).toISOString();

export const MOCK_PASSWORD = "password";

/** Правила заказов — те же значения, что в конфигурации сервера (FR-ORD-01, 07, 11, 12; FR-PAY-06). */
export const PAYMENT_WINDOW_MS = 24 * HOUR;
export const AUTO_APPROVE_MS = 7 * DAY;
export const REVISION_SILENCE_MS = 7 * DAY;
export const DISPUTE_RESOLVE_MS = 48 * HOUR;
export const SERVICE_FEE_PERCENT = 5;
export const serviceFeeOf = (amount: number) => Math.round((amount * SERVICE_FEE_PERCENT) / 100);

// ---------------------------------------------------------------- пользователи

const baseUser = {
  bio: "",
  avatar_url: null,
  banner_url: null,
  availability: "OPEN",
  is_moderator: false,
  email_verified: true,
  email_notifications: true,
  payout_method: null,
  payout_display: null,
  has_tos: false,
  unpaid_count: 0,
} satisfies Partial<Me>;

/** Аккаунты для входа на моках (пароль у всех — `password`). */
const seedUsers = (): Record<MockRole, Me> => ({
  client: {
    ...baseUser,
    id: "11111111-1111-4111-8111-111111111111",
    email: "user@spark.test",
    username: "user42",
    display_name: "Пользователь 42",
    created_at: "2026-09-01T10:00:00Z",
  },
  moderator: {
    ...baseUser,
    id: "22222222-2222-4222-8222-222222222222",
    email: "mod@spark.test",
    username: "moderator",
    display_name: "Модератор",
    availability: "CLOSED",
    is_moderator: true,
    created_at: "2026-08-01T10:00:00Z",
  },
  author: {
    ...baseUser,
    id: "33333333-3333-4333-8333-333333333333",
    email: "author@spark.test",
    username: "author",
    display_name: "Имя автора",
    bio: "Рисую персонажей, адопты и YCH. Люблю лес, лис и драконов.",
    payout_method: "CARD",
    payout_display: "•••• 4242",
    has_tos: true,
    created_at: "2026-06-01T10:00:00Z",
  },
  mira: {
    ...baseUser,
    id: "88888888-8888-4888-8888-888888888888",
    email: "mira@spark.test",
    username: "mira",
    display_name: "Мира",
    payout_method: "YOOMONEY",
    payout_display: "4100 •••• 5678",
    has_tos: true,
    created_at: "2026-07-01T10:00:00Z",
  },
});

export type MockRole = "client" | "moderator" | "author" | "mira";

export const toPublic = (u: Me): UserPublic => ({
  id: u.id,
  username: u.username,
  display_name: u.display_name,
  avatar_url: u.avatar_url,
});

// ---------------------------------------------------------------- ToS

const tosText = `1. Работа начинается после оплаты и заполнения брифа.
2. Срок выполнения считается с момента оплаты.
3. Правки — только в рамках этапа: поза, цвета, детали. Смена идеи после утверждённого скетча — это новый заказ.
4. Не рисую: реализм, сложную механику, гуро.
5. Готовую работу можно использовать как аватар, в соцсетях и для печати в одном экземпляре для себя. Перепродажа и коммерческое использование — по отдельной договорённости.
6. Автор может показывать работу в портфолио.`;

const seedTos = (authorId: string, now: number): TosVersion[] => [
  {
    id: "99999999-9999-4999-8999-000000000003",
    version: 3,
    turnaround_days: 30,
    revisions_per_stage: 2,
    rights: "PERSONAL",
    text: tosText,
    created_at: iso(now - 20 * DAY),
  },
  {
    id: "99999999-9999-4999-8999-000000000002",
    version: 2,
    turnaround_days: 30,
    revisions_per_stage: 3,
    rights: "PERSONAL",
    text: tosText,
    created_at: iso(now - 60 * DAY),
  },
  {
    id: `99999999-9999-4999-8999-${authorId.slice(-12)}`,
    version: 1,
    turnaround_days: 45,
    revisions_per_stage: 3,
    rights: "PERSONAL",
    text: tosText,
    created_at: iso(now - 90 * DAY),
  },
];

const seedMiraTos = (now: number): TosVersion[] => [
  {
    id: "99999999-9999-4999-8999-000000000101",
    version: 1,
    turnaround_days: 21,
    revisions_per_stage: 3,
    rights: "COMMERCIAL",
    text: "Рисую в мягком стиле. Не рисую: меха, гуро. Сроки — до трёх недель.",
    created_at: iso(now - 30 * DAY),
  },
];

// ---------------------------------------------------------------- лоты

export interface MockBid {
  id: string;
  bidderId: string;
  amount: number;
  created_at: string;
}

export interface MockLot {
  id: string;
  title: string;
  category: LotCategory;
  /** Сохранённый статус; ACTIVE/SCHEDULED «доживают» до FINISHED/ACTIVE по времени — см. effectiveStatus. */
  status: LotStatus;
  artistId: string;
  description: string;
  /** URL превью и id их файлов — в одном порядке. */
  previews: string[];
  previewFileIds: string[];
  tags: string[];
  is_nsfw: boolean;
  starting_bid: number;
  min_step: number;
  buyout_price: number | null;
  starts_at: number;
  ends_at: number;
  extensions_count: number;
  bids: MockBid[]; // новые в конце
  order_id: string | null;
  submitted_at: number | null;
  rejection_reason: string | null;
  created_at: number;
}

const descriptions: Record<LotCategory, string> = {
  ADOPT:
    "Оригинальный персонаж: полноразмерный референс-лист, PNG 4000 px без фона и PSD со слоями. После передачи все права на персонажа — у вас.",
  YCH:
    "Поза и фон уже нарисованы — дорисую под вашего персонажа: лайн, плоский цвет и мягкие тени. Входит: один персонаж, простой фон. Не рисую: меха и сложную броню.",
  COMMISSION:
    "Портрет вашего персонажа: скетч на согласование, цвет, финал с тенями. Входит: один персонаж, однотонный или градиентный фон. Не рисую: реализм, гуро, сложную технику.",
};

type Seed = {
  title: string;
  category: LotCategory;
  endsInMin: number;
  bid: number | null;
  buyout: number | null;
  tags: string[];
  nsfw?: boolean;
  scheduled?: boolean;
};

const seeds: Seed[] = [
  { title: "Лесной дух", category: "ADOPT", endsInMin: 134, bid: 120000, buyout: 300000, tags: ["фэнтези", "лес"] },
  { title: "YCH: котик в шляпе", category: "YCH", endsInMin: 2, bid: 120000, buyout: 300000, tags: ["фурри", "чиби", "полный рост"] },
  { title: "Портрет по пояс", category: "COMMISSION", endsInMin: 600, bid: null, buyout: 300000, tags: ["портрет"] },
  { title: "Ночная лиса", category: "ADOPT", endsInMin: 60 * 30, bid: 90000, buyout: null, tags: ["фурри", "лиса"] },
  { title: "YCH: дуэт на крыше", category: "YCH", endsInMin: 60 * 50, bid: null, buyout: 250000, tags: ["пара", "фон"], scheduled: true },
  { title: "Чиби-скетч", category: "COMMISSION", endsInMin: 45, bid: 50000, buyout: null, tags: ["чиби", "скетч"] },
  { title: "Дракон-бариста", category: "ADOPT", endsInMin: 300, bid: 210000, buyout: 400000, tags: ["дракон", "фэнтези"], nsfw: true },
  { title: "Полный рост + фон", category: "COMMISSION", endsInMin: 900, bid: 350000, buyout: 600000, tags: ["полный рост", "фон"] },
];

export const lotId = (i: number) => `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`;
const bidId = (lot: number, n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(lot * 100 + n).padStart(12, "0")}`;
export const orderId = (n: number) => `66666666-6666-4666-8666-${String(n).padStart(12, "0")}`;

function baseLot(over: Partial<MockLot> & Pick<MockLot, "id" | "title" | "category" | "artistId" | "status">, now: number): MockLot {
  return {
    description: descriptions[over.category],
    previews: [],
    previewFileIds: [],
    tags: [],
    is_nsfw: false,
    starting_bid: 50000,
    min_step: 10000,
    buyout_price: null,
    starts_at: now - DAY,
    ends_at: now + DAY,
    extensions_count: 0,
    bids: [],
    order_id: null,
    submitted_at: null,
    rejection_reason: null,
    created_at: now - 2 * DAY,
    ...over,
  };
}

function seedLots(users: Record<MockRole, Me>, now: number): MockLot[] {
  const step = 10000; // 100 ₽
  const lots: MockLot[] = Array.from({ length: 30 }, (_, i) => {
    const s = seeds[i % seeds.length]!;
    const ends = now + (s.endsInMin + i * 7) * MIN;
    const starts = s.scheduled ? now + 2 * HOUR : now - DAY;
    // История ставок: три ставки с шагом, лидер — Мира (Клиент user42 может перебить).
    const bids: MockBid[] = [];
    if (s.bid) {
      const bidders = [users.mira.id, users.client.id, users.mira.id];
      [s.bid - 2 * step, s.bid - step, s.bid].forEach((amount, n) =>
        bids.push({ id: bidId(i, n), bidderId: bidders[n]!, amount, created_at: iso(now - (3 - n) * 40 * MIN) }),
      );
    }
    return baseLot(
      {
        id: lotId(i),
        title: i < seeds.length ? s.title : `${s.title} #${i + 1}`,
        category: s.category,
        status: s.scheduled ? "SCHEDULED" : "ACTIVE",
        artistId: users.author.id,
        tags: s.tags,
        is_nsfw: Boolean(s.nsfw),
        min_step: step,
        buyout_price: s.buyout,
        starts_at: starts,
        ends_at: s.scheduled ? ends + 2 * HOUR : ends,
        bids,
        submitted_at: starts - 3 * HOUR,
        created_at: starts - 4 * HOUR,
      },
      now,
    );
  });

  // Лоты вне каталога: завершённый и выкупленный — чтобы было видно эти состояния страницы лота.
  lots.push(
    {
      ...lots[0]!,
      id: lotId(30),
      title: "Звёздный олень",
      status: "FINISHED",
      starts_at: now - 3 * DAY,
      ends_at: now - 2 * HOUR,
      bids: [{ id: bidId(30, 0), bidderId: users.mira.id, amount: 150000, created_at: iso(now - 3 * HOUR) }],
      order_id: orderId(1051),
    },
    {
      ...lots[1]!,
      id: lotId(31),
      title: "YCH: кофе на подоконнике",
      status: "BOUGHT_OUT",
      starts_at: now - 2 * DAY,
      ends_at: now - 20 * MIN,
      bids: [{ id: bidId(31, 0), bidderId: users.client.id, amount: 300000, created_at: iso(now - 20 * MIN) }],
      order_id: orderId(1050),
    },
  );

  // Кабинет Автора (экран 09): черновик, отклонённый, на проверке, отменённый.
  const own = (i: number, over: Partial<MockLot> & Pick<MockLot, "title" | "category" | "status">) =>
    baseLot({ id: lotId(i), artistId: users.author.id, starts_at: now + DAY, ends_at: now + 3 * DAY, ...over }, now);
  lots.push(
    own(32, { title: "Ночная лиса II", category: "ADOPT", status: "DRAFT", description: "", created_at: now - HOUR }),
    own(33, {
      title: "Чиби-скетч: эмоции",
      category: "COMMISSION",
      status: "REJECTED",
      tags: ["чиби"],
      submitted_at: now - 30 * HOUR,
      rejection_reason: "Превью не являются работами автора. Добавьте свои работы и отправьте лот снова.",
      created_at: now - 2 * DAY,
    }),
    own(34, {
      title: "YCH: пикник у озера",
      category: "YCH",
      status: "PENDING_REVIEW",
      tags: ["пикник", "лето"],
      buyout_price: 300000,
      submitted_at: now - 2 * HOUR,
      created_at: now - 3 * HOUR,
    }),
    own(35, {
      title: "Олень в тумане",
      category: "ADOPT",
      status: "CANCELLED",
      starts_at: now - 5 * DAY,
      ends_at: now - 3 * DAY,
      submitted_at: now - 6 * DAY,
      created_at: now - 7 * DAY,
    }),
  );

  // Очередь модерации (экран 14): лоты Миры на проверке, старые сверху.
  const queue: [string, LotCategory, number, boolean][] = [
    ["Лесной дух 2", "ADOPT", 5, false],
    ["Портрет в стиле аниме", "COMMISSION", 4, false],
    ["Ночная сова", "ADOPT", 3, true],
    ["Чиби-пара", "YCH", 1, false],
  ];
  queue.forEach(([title, category, hoursAgo, nsfw], n) =>
    lots.push(
      baseLot(
        {
          id: lotId(36 + n),
          title,
          category,
          status: "PENDING_REVIEW",
          artistId: users.mira.id,
          is_nsfw: nsfw,
          tags: ["mira"],
          starts_at: now + 6 * HOUR,
          ends_at: now + 54 * HOUR,
          submitted_at: now - hoursAgo * HOUR - n * 5 * MIN,
          created_at: now - (hoursAgo + 1) * HOUR,
        },
        now,
      ),
    ),
  );
  return lots;
}

/** Статус по часам: сервер переводит лоты тикером каждые 5 с (FR-AUC-05), моки — при чтении. */
export function effectiveStatus(lot: MockLot, now = Date.now()): LotStatus {
  if (lot.status === "SCHEDULED" && lot.starts_at <= now) return lot.ends_at <= now ? "FINISHED" : "ACTIVE";
  if (lot.status === "ACTIVE" && lot.ends_at <= now) return "FINISHED";
  return lot.status;
}

// ---------------------------------------------------------------- портфолио и отзывы

const portfolioTitles = ["Лесной дух", "Рыжая лиса", "Дракон в облаках", "Чиби-кот", "Портрет", "Ночной город", "Олень", "Совы"];

function seedPortfolio(now: number): S["PortfolioItem"][] {
  const heights = [320, 420, 260, 380, 300, 460];
  return Array.from({ length: 30 }, (_, i) => ({
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`,
    image_url: "",
    width: 320,
    height: heights[i % heights.length]!,
    title: `${portfolioTitles[i % portfolioTitles.length]}${i >= portfolioTitles.length ? ` #${i + 1}` : ""}`,
    tags: i % 2 ? ["фурри"] : ["фэнтези"],
    is_nsfw: i % 7 === 3,
    lot_id: null,
    created_at: iso(now - i * DAY),
  }));
}

function seedReviews(users: Record<MockRole, Me>, now: number): S["Review"][] {
  const lots: { title: string; category: LotCategory }[] = [
    { title: "Котик в шляпе", category: "YCH" },
    { title: "Портрет по пояс", category: "COMMISSION" },
    { title: "Лунная сова", category: "ADOPT" },
  ];
  // 10 оценок «5» и 2 — «4»: среднее 4,83 (FR-REV-02).
  return Array.from({ length: 12 }, (_, i) => {
    const lot = lots[i % lots.length]!;
    return {
      id: `cccccccc-cccc-4ccc-8ccc-${String(i).padStart(12, "0")}`,
      rating: i === 1 || i === 7 ? 4 : 5,
      comment:
        i % 2
          ? "Всё в срок, правки внесены быстро. Персонаж получился именно таким, как я хотела."
          : "Отличная работа и приятное общение. Обязательно вернусь за новым заказом.",
      author: { ...toPublic(i % 2 ? users.mira : users.client) },
      lot: { id: lotId(40 + i), title: lot.title, category: lot.category, preview_url: null },
      created_at: iso(now - (i + 1) * 3 * DAY),
    };
  });
}

// ---------------------------------------------------------------- заказы (SPEC 5.2, 5.3)

export interface MockStage {
  id: string;
  stage_order: number;
  title: string;
  status: StageStatus;
  revisions_used: number;
  revisions_limit: number;
  is_final: boolean;
  file: FileRef | null;
  note: string | null;
  version: number;
  submitted_at: number | null;
  revisions: S["StageRevision"][];
}

export interface MockEvent {
  id: string;
  actorId: string | null;
  from_status: OrderStatus | null;
  to_status: OrderStatus | null;
  title: string;
  created_at: number;
}

export interface MockDispute {
  id: string;
  status: S["DisputeStatus"];
  openedById: string;
  reason: string;
  attachments: FileRef[];
  artist_reply: string | null;
  resolution_comment: string | null;
  extend_days: number | null;
  created_at: number;
  resolved_at: number | null;
}

export interface MockOrder {
  id: string;
  number: number;
  lotId: string;
  lot: S["LotRef"];
  buyerId: string;
  artistId: string;
  status: OrderStatus;
  cancel_reason_type: OrderCancelReason | null;
  cancel_reason: string | null;
  tos: TosVersion;
  brief: { text: string; references: FileRef[]; deadline_wish: string | null } | null;
  amount: number;
  service_fee: number;
  payment_deadline: number;
  paid_at: number | null;
  work_deadline: number | null;
  stages: MockStage[];
  events: MockEvent[];
  transactions: S["Transaction"][];
  disputes: MockDispute[];
  review: S["Review"] | null;
  created_at: number;
}

/** Этапы по категории (FR-ORD-04): Адопт — «Передача»; YCH — Скетч → Финал; Коммишен — Скетч → Цвет → Финал. */
const STAGE_TITLES: Record<LotCategory, string[]> = {
  ADOPT: ["Передача"],
  YCH: ["Скетч", "Финал"],
  COMMISSION: ["Скетч", "Цвет", "Финал"],
};

export function makeStages(order: Pick<MockOrder, "id" | "lot" | "tos">): MockStage[] {
  const titles = STAGE_TITLES[order.lot.category];
  return titles.map((title, i) => ({
    id: `77777777-7777-4777-8777-${order.id.slice(-8)}${String(i + 1).padStart(4, "0")}`,
    stage_order: i + 1,
    title,
    status: "PENDING",
    revisions_used: 0,
    revisions_limit: order.lot.category === "ADOPT" ? 0 : order.tos.revisions_per_stage,
    is_final: i === titles.length - 1,
    file: null,
    note: null,
    version: 0,
    submitted_at: null,
    revisions: [],
  }));
}

let fileSeq = 0;
/** Файл, будто загруженный раньше: приватная ссылка живёт 15 минут (SPEC 6.6). */
export function mockFile(name: string, contentType = "image/png", size = 1_400_000): FileRef {
  fileSeq += 1;
  return {
    id: `ffffffff-ffff-4fff-8fff-${String(fileSeq).padStart(12, "0")}`,
    url: "about:blank",
    url_expires_at: iso(Date.now() + 15 * MIN),
    content_type: contentType,
    size,
    visibility: "PRIVATE",
    original_name: name,
  };
}

let eventSeq = 0;
export function orderEvent(
  actorId: string | null,
  title: string,
  at: number,
  from: OrderStatus | null = null,
  to: OrderStatus | null = null,
): MockEvent {
  eventSeq += 1;
  return { id: `eeeeeeee-eeee-4eee-8eee-${String(eventSeq).padStart(12, "0")}`, actorId, from_status: from, to_status: to, title, created_at: at };
}

let txSeq = 0;
export function transaction(type: S["TransactionType"], amount: number, at: number): S["Transaction"] {
  txSeq += 1;
  return { id: `dddddddd-dddd-4ddd-8ddd-${String(txSeq).padStart(12, "0")}`, type, status: "SUCCEEDED", amount, created_at: iso(at) };
}

/** Заказ на победителя лота (FR-ORD-01): AWAITING_PAYMENT, сумма — итоговая ставка, 24 часа на оплату. */
export function newOrder(
  lot: Pick<MockLot, "id" | "title" | "category" | "previews" | "artistId">,
  buyerId: string,
  amount: number,
  number: number,
  at: number,
): MockOrder {
  const tos = db?.tos[lot.artistId]?.[0] ?? seedTos(lot.artistId, at)[0]!;
  return {
    id: orderId(number),
    number,
    lotId: lot.id,
    lot: { id: lot.id, title: lot.title, category: lot.category, preview_url: lot.previews[0] ?? null },
    buyerId,
    artistId: lot.artistId,
    status: "AWAITING_PAYMENT",
    cancel_reason_type: null,
    cancel_reason: null,
    tos,
    brief: null,
    amount,
    service_fee: serviceFeeOf(amount),
    payment_deadline: at + PAYMENT_WINDOW_MS,
    paid_at: null,
    work_deadline: null,
    stages: [],
    events: [orderEvent(null, "Торги завершены, заказ создан", at, null, "AWAITING_PAYMENT")],
    transactions: [],
    disputes: [],
    review: null,
    created_at: at,
  };
}

/** Оплата прошла (FR-PAY-03): HOLD, этапы по категории, срок выполнения — от момента оплаты. */
export function markPaid(order: MockOrder, at: number) {
  order.status = "IN_PROGRESS";
  order.paid_at = at;
  order.work_deadline = at + order.tos.turnaround_days * DAY;
  order.stages = makeStages(order);
  order.transactions.push(transaction("HOLD", order.amount + order.service_fee, at));
  order.events.push(orderEvent(null, "Оплачен, деньги удержаны (HOLD)", at, "AWAITING_PAYMENT", "IN_PROGRESS"));
}

function submitStage(order: MockOrder, stage: MockStage, at: number, fileName: string, note: string | null = null) {
  stage.status = "SUBMITTED";
  stage.version += 1;
  stage.submitted_at = at;
  stage.file = mockFile(fileName);
  stage.note = note;
  order.events.push(orderEvent(order.artistId, `${stage.title} загружен`, at));
}

function approveStage(order: MockOrder, stage: MockStage, at: number) {
  stage.status = "APPROVED";
  order.events.push(orderEvent(order.buyerId, `${stage.title} утверждён`, at));
}

function requestRevision(order: MockOrder, stage: MockStage, at: number, comment: string) {
  stage.status = "REVISION_REQUESTED";
  stage.revisions_used += 1;
  stage.revisions.push({ id: crypto.randomUUID(), comment, attachment: null, created_at: iso(at) });
  order.events.push(orderEvent(order.buyerId, `Запрошены правки: ${stage.title}`, at));
}

function seedOrders(users: Record<MockRole, Me>, lots: MockLot[], now: number): MockOrder[] {
  // Лоты, по которым созданы заказы, — завершены и в каталог не попадают.
  const finishedLot = (i: number, title: string, category: LotCategory, status: LotStatus = "FINISHED") => {
    const lot = baseLot(
      { id: lotId(i), title, category, status, artistId: users.author.id, starts_at: now - 50 * DAY, ends_at: now - 40 * DAY },
      now,
    );
    lots.push(lot);
    return lot;
  };
  const brief = (text: string, refs: string[] = ["referens.png"]) => ({
    text,
    references: refs.map((r) => mockFile(r)),
    deadline_wish: "к 20 декабря",
  });

  const orders: MockOrder[] = [];
  const add = (lot: MockLot, buyer: Me, amount: number, number: number, createdAgo: number) => {
    const o = newOrder(lot, buyer.id, amount, number, now - createdAgo);
    lot.order_id = o.id;
    orders.push(o);
    return o;
  };

  // #1042 YCH в работе: скетч утверждён, финал загружен второй раз после правок (экран 08).
  const o1042 = add(finishedLot(50, "YCH: котик в шляпе", "YCH", "BOUGHT_OUT"), users.client, 120000, 1042, 4 * DAY);
  o1042.brief = brief("Мой персонаж — рыжий кот в синей шляпе с пером. Поза как на YCH, хвост трубой.");
  markPaid(o1042, now - 4 * DAY + HOUR);
  submitStage(o1042, o1042.stages[0]!, now - 3 * DAY, "sketch.png");
  approveStage(o1042, o1042.stages[0]!, now - 3 * DAY + 16 * HOUR);
  submitStage(o1042, o1042.stages[1]!, now - 2 * DAY, "final_v1.png");
  requestRevision(o1042, o1042.stages[1]!, now - 40 * HOUR, "Шляпа должна быть синей, а не фиолетовой.");
  submitStage(o1042, o1042.stages[1]!, now - 2 * HOUR, "final_v2.png", "Исправила цвет шляпы, как просили.");

  // #1043 адопт ждёт оплаты.
  add(finishedLot(51, "Лесной дух", "ADOPT"), users.client, 200000, 1043, 2 * HOUR);

  // #1050 YCH ждёт оплаты и брифа (экран 06) — выкуплен 20 минут назад.
  add(lots.find((l) => l.id === lotId(31))!, users.client, 300000, 1050, 20 * MIN);

  // #1031 коммишен завершён, отзыва ещё нет.
  const o1031 = add(finishedLot(52, "Портрет по пояс", "COMMISSION"), users.client, 300000, 1031, 30 * DAY);
  o1031.brief = brief("Портрет по пояс, тёплый свет, персонаж улыбается.");
  markPaid(o1031, now - 30 * DAY + HOUR);
  o1031.stages.forEach((s, i) => {
    submitStage(o1031, s, now - (25 - i * 5) * DAY, `${s.title.toLowerCase()}.png`);
    approveStage(o1031, s, now - (24 - i * 5) * DAY);
  });
  o1031.status = "COMPLETED";
  o1031.transactions.push(transaction("RELEASE", o1031.amount, now - 14 * DAY));
  o1031.events.push(orderEvent(users.client.id, "Заказ завершён, выплата Автору (RELEASE)", now - 14 * DAY, "IN_PROGRESS", "COMPLETED"));

  // #1020 адопт отменён из-за неоплаты.
  const o1020 = add(finishedLot(53, "Ночная лиса", "ADOPT"), users.client, 90000, 1020, 12 * DAY);
  o1020.status = "CANCELLED";
  o1020.cancel_reason_type = "UNPAID";
  o1020.events.push(orderEvent(null, "Не оплачен за 24 часа — заказ отменён", now - 11 * DAY, "AWAITING_PAYMENT", "CANCELLED"));

  // #1045 коммишен в работе, срок выполнения прошёл — Клиент может открыть спор (FR-ORD-11).
  const o1045 = add(finishedLot(54, "Полный рост + фон", "COMMISSION"), users.client, 350000, 1045, 36 * DAY);
  o1045.brief = brief("Полный рост, фон — ночной город.", ["pose.png", "palette.png"]);
  markPaid(o1045, now - 35 * DAY);
  submitStage(o1045, o1045.stages[0]!, now - 30 * DAY, "sketch.png");
  approveStage(o1045, o1045.stages[0]!, now - 29 * DAY);

  // #1038 YCH в споре: срок прошёл, Автор оставил объяснение (экран 16).
  const o1038 = add(finishedLot(55, "YCH: дуэт на крыше", "YCH"), users.client, 220000, 1038, 40 * DAY);
  o1038.brief = brief("Два персонажа на крыше, ночь, звёзды.");
  markPaid(o1038, now - 39 * DAY);
  submitStage(o1038, o1038.stages[0]!, now - 35 * DAY, "sketch.png");
  approveStage(o1038, o1038.stages[0]!, now - 34 * DAY);
  o1038.events.push(orderEvent(null, "Срок выполнения истёк", o1038.work_deadline!));
  o1038.status = "DISPUTE";
  o1038.disputes.push({
    id: "abababab-abab-4bab-8bab-000000001038",
    status: "OPEN",
    openedById: users.client.id,
    reason: "Срок выполнения прошёл, финал так и не загружен. Автор не отвечает в заказе.",
    attachments: [],
    artist_reply: "Заболела, финал будет готов за 3–4 дня. Скетч утверждён, работа в процессе.",
    resolution_comment: null,
    extend_days: null,
    created_at: now - 7 * HOUR,
    resolved_at: null,
  });
  o1038.events.push(orderEvent(users.client.id, "Клиент открыл спор", now - 7 * HOUR, "IN_PROGRESS", "DISPUTE"));

  // #0987 коммишен в споре: Автор 7 дней не отвечает на правки, объяснения пока нет.
  const o987 = add(finishedLot(56, "Чиби-скетч", "COMMISSION"), users.mira, 150000, 987, 20 * DAY);
  o987.brief = brief("Чиби в пижаме, с подушкой.");
  markPaid(o987, now - 20 * DAY);
  submitStage(o987, o987.stages[0]!, now - 16 * DAY, "sketch.png");
  requestRevision(o987, o987.stages[0]!, now - 15 * DAY, "Сделайте выражение лица сонным.");
  o987.status = "DISPUTE";
  o987.disputes.push({
    id: "abababab-abab-4bab-8bab-000000000987",
    status: "OPEN",
    openedById: users.mira.id,
    reason: "Запросила правки две недели назад, ответа нет.",
    attachments: [],
    artist_reply: null,
    resolution_comment: null,
    extend_days: null,
    created_at: now - 36 * HOUR,
    resolved_at: null,
  });
  o987.events.push(orderEvent(users.mira.id, "Клиент открыл спор", now - 36 * HOUR, "IN_PROGRESS", "DISPUTE"));

  // #1051 адопт Миры ждёт оплаты — Автор видит его во вкладке «Я продаю».
  add(lots.find((l) => l.id === lotId(30))!, users.mira, 150000, 1051, 2 * HOUR);

  return orders;
}

/** Срок, после которого Клиент может открыть спор (FR-ORD-11): срок выполнения или 7 суток молчания после правок. */
export function disputeAvailableAt(order: MockOrder): number | null {
  if (order.status !== "IN_PROGRESS" || order.work_deadline === null) return null;
  const candidates = [order.work_deadline];
  for (const stage of order.stages) {
    const last = stage.revisions.at(-1);
    if (stage.status === "REVISION_REQUESTED" && last) candidates.push(Date.parse(last.created_at) + REVISION_SILENCE_MS);
  }
  return Math.min(...candidates);
}

// ---------------------------------------------------------------- уведомления

export type MockNotification = Notification & { userId: string };

function seedNotifications(users: Record<MockRole, Me>, now: number): MockNotification[] {
  const n = (i: number, userId: string, over: Omit<Notification, "id">): MockNotification => ({
    id: `55555555-5555-4555-8555-${String(i).padStart(12, "0")}`,
    userId,
    ...over,
  });
  const client = users.client.id;
  const author = users.author.id;
  return [
    n(1, client, {
      type: "OUTBID",
      title: "Вашу ставку перебили",
      body: "«Лесной дух»: новая ставка 1 400 ₽. До конца торгов 12 мин.",
      link: `/lot/${lotId(0)}`,
      is_read: false,
      created_at: iso(now - 5 * MIN),
    }),
    n(2, client, {
      type: "AUCTION_WON",
      title: "Вы выиграли аукцион",
      body: "«YCH: кофе на подоконнике» — оплатите в течение 24 часов, иначе заказ отменится.",
      link: `/checkout/${orderId(1050)}`,
      is_read: false,
      created_at: iso(now - 20 * MIN),
    }),
    n(3, client, {
      type: "STAGE_SUBMITTED",
      title: "Этап загружен",
      body: "Автор загрузил «Финал» по заказу #1042. Проверьте и утвердите или запросите правки.",
      link: `/orders/${orderId(1042)}`,
      is_read: false,
      created_at: iso(now - 2 * HOUR),
    }),
    n(4, client, {
      type: "LOT_FINISHED",
      title: "Торги закончились",
      body: "«Ночная лиса»: торги завершены, вы не выиграли.",
      link: `/lot/${lotId(3)}`,
      is_read: true,
      created_at: iso(now - 26 * HOUR),
    }),
    n(5, client, {
      type: "DISPUTE_RESOLVED",
      title: "Спор решён",
      body: "Модератор продлил срок по заказу #1031 на 7 дней.",
      link: `/orders/${orderId(1031)}`,
      is_read: true,
      created_at: iso(now - 2 * DAY),
    }),
    n(6, author, {
      type: "BID_ON_YOUR_LOT",
      title: "На ваш лот поставили ставку",
      body: "«Лесной дух»: новая ставка 1 200 ₽.",
      link: `/lot/${lotId(0)}`,
      is_read: false,
      created_at: iso(now - 40 * MIN),
    }),
    n(7, author, {
      type: "LOT_REJECTED",
      title: "Лот отклонён",
      body: "«Чиби-скетч: эмоции» не прошёл модерацию. Причина в разделе «Мои лоты».",
      link: "/dashboard/lots",
      is_read: false,
      created_at: iso(now - 26 * HOUR),
    }),
    n(8, author, {
      type: "DISPUTE_OPENED",
      title: "Открыт спор",
      body: "Клиент открыл спор по заказу #0987. Оставьте объяснение для Модератора.",
      link: `/orders/${orderId(987)}`,
      is_read: true,
      created_at: iso(now - 36 * HOUR),
    }),
  ];
}

// ---------------------------------------------------------------- состояние

export interface MockDb {
  users: Me[];
  roles: Record<MockRole, string>;
  tos: Record<string, TosVersion[]>; // userId → версии, новые первыми
  tosAcceptances: Set<string>; // `${userId}:${lotId}:${tosVersionId}`
  lots: MockLot[];
  portfolio: Record<string, S["PortfolioItem"][]>; // userId → работы
  reviews: Record<string, S["Review"][]>; // userId → отзывы
  orders: MockOrder[];
  notifications: MockNotification[]; // новые первыми
  files: Map<string, FileRef>;
  verifiedTokens: Set<string>;
}

function seed(): MockDb {
  const now = Date.now();
  const users = seedUsers();
  const lots = seedLots(users, now);
  const partial: Pick<MockDb, "tos"> = {
    tos: { [users.author.id]: seedTos(users.author.id, now), [users.mira.id]: seedMiraTos(now) },
  };
  db = partial as MockDb; // newOrder берёт актуальную ToS Автора из базы
  const orders = seedOrders(users, lots, now);
  return {
    users: Object.values(users),
    roles: { client: users.client.id, moderator: users.moderator.id, author: users.author.id, mira: users.mira.id },
    tos: partial.tos,
    tosAcceptances: new Set(),
    lots,
    portfolio: { [users.author.id]: seedPortfolio(now) },
    reviews: { [users.author.id]: seedReviews(users, now) },
    orders,
    notifications: seedNotifications(users, now),
    files: new Map(),
    verifiedTokens: new Set(),
  };
}

// Объявление и заполнение разделены: seed() уже обращается к db (newOrder берёт ToS Автора).
export let db: MockDb = undefined as unknown as MockDb;
db = seed();

export function resetMockDb(): void {
  db = seed();
}

export const findUser = (id: string | null | undefined) => db.users.find((u) => u.id === id) ?? null;
export const findUserByUsername = (username: string) => db.users.find((u) => u.username === username) ?? null;
export const currentTos = (userId: string) => db.tos[userId]?.[0] ?? null;
export const findOrder = (id: string | readonly string[] | undefined) => db.orders.find((o) => o.id === id) ?? null;
/** Номер следующего заказа для показа (#1052…). */
export const nextOrderNumber = () => Math.max(...db.orders.map((o) => o.number)) + 1;
