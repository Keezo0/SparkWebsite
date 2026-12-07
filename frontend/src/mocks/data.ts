// Изменяемая «база» моков: пользователи, лоты со ставками, ToS, портфолио, отзывы, файлы.
// Обработчики MSW (handlers.ts) читают и меняют её так же, как это будет делать сервер.
// Типы — из openapi.yaml, так что моки ломаются вместе с контрактом.
// resetMockDb() возвращает исходное состояние (вызывается перед каждым тестом).
import type {
  LotCategory,
  LotStatus,
  Me,
  Notification,
  OrderSummary,
  UserPublic,
} from "@/shared/api/types";
import type { components } from "@/shared/api/schema";

type S = components["schemas"];

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();

export const MOCK_PASSWORD = "password";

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

const seedTos = (authorId: string): S["TosVersion"][] => [
  {
    id: "99999999-9999-4999-8999-000000000003",
    version: 3,
    turnaround_days: 30,
    revisions_per_stage: 2,
    rights: "PERSONAL",
    text: tosText,
    created_at: iso(Date.now() - 20 * DAY),
  },
  {
    id: "99999999-9999-4999-8999-000000000002",
    version: 2,
    turnaround_days: 30,
    revisions_per_stage: 3,
    rights: "PERSONAL",
    text: tosText,
    created_at: iso(Date.now() - 60 * DAY),
  },
  {
    id: `99999999-9999-4999-8999-${authorId.slice(-12)}`,
    version: 1,
    turnaround_days: 45,
    revisions_per_stage: 3,
    rights: "PERSONAL",
    text: tosText,
    created_at: iso(Date.now() - 90 * DAY),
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
  previews: string[];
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

const lotId = (i: number) => `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`;
const bidId = (lot: number, n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(lot * 100 + n).padStart(12, "0")}`;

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
    return {
      id: lotId(i),
      title: i < seeds.length ? s.title : `${s.title} #${i + 1}`,
      category: s.category,
      status: s.scheduled ? "SCHEDULED" : "ACTIVE",
      artistId: users.author.id,
      description: descriptions[s.category],
      previews: [],
      tags: s.tags,
      is_nsfw: Boolean(s.nsfw),
      starting_bid: 50000,
      min_step: step,
      buyout_price: s.buyout,
      starts_at: starts,
      ends_at: s.scheduled ? ends + 2 * HOUR : ends,
      extensions_count: 0,
      bids,
      order_id: null,
      created_at: starts - HOUR,
    };
  });

  // Лоты вне каталога: завершённый и выкупленный — чтобы было видно эти состояния страницы лота.
  lots.push(
    {
      ...lots[0]!,
      id: lotId(30),
      title: "Звёздный олень",
      status: "FINISHED",
      starts_at: now - 3 * DAY,
      ends_at: now - DAY,
      bids: [{ id: bidId(30, 0), bidderId: users.mira.id, amount: 150000, created_at: iso(now - DAY - HOUR) }],
      order_id: "66666666-6666-4666-8666-000000000030",
    },
    {
      ...lots[1]!,
      id: lotId(31),
      title: "YCH: кофе на подоконнике",
      status: "BOUGHT_OUT",
      starts_at: now - 2 * DAY,
      ends_at: now - DAY,
      bids: [{ id: bidId(31, 0), bidderId: users.client.id, amount: 300000, created_at: iso(now - DAY) }],
      order_id: "66666666-6666-4666-8666-000000000031",
    },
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

// ---------------------------------------------------------------- уведомления и заказы (для шапки)

const seedNotifications = (now: number): Notification[] => [
  {
    id: "55555555-5555-4555-8555-000000000001",
    type: "OUTBID",
    title: "Вашу ставку перебили",
    body: "«Лесной дух»: новая ставка 1 400 ₽. До конца торгов 12 мин.",
    link: `/lot/${lotId(0)}`,
    is_read: false,
    created_at: iso(now - 5 * MIN),
  },
  {
    id: "55555555-5555-4555-8555-000000000002",
    type: "AUCTION_WON",
    title: "Вы выиграли аукцион",
    body: "«YCH: котик в шляпе» — оплатите до 27.11 14:00, иначе заказ отменится.",
    link: "/checkout/66666666-6666-4666-8666-000000000001",
    is_read: false,
    created_at: iso(now - HOUR),
  },
  {
    id: "55555555-5555-4555-8555-000000000003",
    type: "STAGE_SUBMITTED",
    title: "Этап загружен",
    body: "Автор загрузил «Финал» по заказу #1042. Проверьте и утвердите или запросите правки.",
    link: "/orders/66666666-6666-4666-8666-000000001042",
    is_read: false,
    created_at: iso(now - 3 * HOUR),
  },
  {
    id: "55555555-5555-4555-8555-000000000004",
    type: "LOT_APPROVED",
    title: "Лот одобрен",
    body: "«Ночная лиса» прошёл модерацию, торги начнутся 26.11 в 12:00.",
    link: `/lot/${lotId(3)}`,
    is_read: true,
    created_at: iso(now - 26 * HOUR),
  },
];

export const mockOrders = (buyer: UserPublic, artist: UserPublic): OrderSummary[] => [
  {
    id: "66666666-6666-4666-8666-000000001042",
    number: 1042,
    lot: { id: lotId(1), title: "YCH: котик в шляпе", category: "YCH", preview_url: null },
    status: "IN_PROGRESS",
    cancel_reason_type: null,
    buyer,
    artist,
    amount: 120000,
    service_fee: 6000,
    total: 126000,
    current_stage: { id: "77777777-7777-4777-8777-000000000002", title: "Финал", status: "SUBMITTED" },
    payment_deadline: iso(Date.now() - 48 * HOUR),
    has_review: false,
    created_at: iso(Date.now() - 72 * HOUR),
  },
];

// ---------------------------------------------------------------- состояние

export interface MockDb {
  users: Me[];
  roles: Record<MockRole, string>;
  tos: Record<string, S["TosVersion"][]>; // userId → версии, новые первыми
  tosAcceptances: Set<string>; // `${userId}:${lotId}:${tosVersionId}`
  lots: MockLot[];
  portfolio: Record<string, S["PortfolioItem"][]>; // userId → работы
  reviews: Record<string, S["Review"][]>; // userId → отзывы
  notifications: Notification[];
  files: Map<string, S["FileRef"]>;
  verifiedTokens: Set<string>;
}

function seed(): MockDb {
  const now = Date.now();
  const users = seedUsers();
  return {
    users: Object.values(users),
    roles: { client: users.client.id, moderator: users.moderator.id, author: users.author.id, mira: users.mira.id },
    tos: { [users.author.id]: seedTos(users.author.id) },
    tosAcceptances: new Set(),
    lots: seedLots(users, now),
    portfolio: { [users.author.id]: seedPortfolio(now) },
    reviews: { [users.author.id]: seedReviews(users, now) },
    notifications: seedNotifications(now),
    files: new Map(),
    verifiedTokens: new Set(),
  };
}

export let db: MockDb = seed();

export function resetMockDb(): void {
  db = seed();
}

export const findUser = (id: string | null | undefined) => db.users.find((u) => u.id === id) ?? null;
export const findUserByUsername = (username: string) => db.users.find((u) => u.username === username) ?? null;
export const currentTos = (userId: string) => db.tos[userId]?.[0] ?? null;
