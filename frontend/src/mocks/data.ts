// Фикстуры для моков. Типы — из openapi.yaml, так что моки ломаются вместе с контрактом.
import type { LotCard, Me, Notification, OrderSummary, UserPublic } from "@/shared/api/types";

const HOUR = 3600_000;
const now = () => Date.now();
const iso = (ms: number) => new Date(ms).toISOString();

export const mockUsers = {
  client: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "user@spark.test",
    username: "user42",
    display_name: "Пользователь 42",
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
    created_at: "2026-09-01T10:00:00Z",
  },
  moderator: {
    id: "22222222-2222-4222-8222-222222222222",
    email: "mod@spark.test",
    username: "moderator",
    display_name: "Модератор",
    bio: "",
    avatar_url: null,
    banner_url: null,
    availability: "CLOSED",
    is_moderator: true,
    email_verified: true,
    email_notifications: true,
    payout_method: null,
    payout_display: null,
    has_tos: false,
    unpaid_count: 0,
    created_at: "2026-08-01T10:00:00Z",
  },
} satisfies Record<string, Me>;

export const MOCK_PASSWORD = "password";

const artist: UserPublic = {
  id: "33333333-3333-4333-8333-333333333333",
  username: "author",
  display_name: "Имя автора",
  avatar_url: null,
};

type Seed = Pick<LotCard, "title" | "category"> & { endsInMin: number; bid: number | null; buyout: number | null; nsfw?: boolean; scheduled?: boolean };

const seeds: Seed[] = [
  { title: "Лесной дух", category: "ADOPT", endsInMin: 134, bid: 120000, buyout: 300000 },
  { title: "YCH: котик в шляпе", category: "YCH", endsInMin: 2, bid: 120000, buyout: 300000 },
  { title: "Портрет по пояс", category: "COMMISSION", endsInMin: 600, bid: null, buyout: 300000 },
  { title: "Ночная лиса", category: "ADOPT", endsInMin: 60 * 30, bid: 90000, buyout: null },
  { title: "YCH: дуэт на крыше", category: "YCH", endsInMin: 60 * 50, bid: null, buyout: 250000, scheduled: true },
  { title: "Чиби-скетч", category: "COMMISSION", endsInMin: 45, bid: 50000, buyout: null },
  { title: "Дракон-бариста", category: "ADOPT", endsInMin: 300, bid: 210000, buyout: 400000, nsfw: true },
  { title: "Полный рост + фон", category: "COMMISSION", endsInMin: 900, bid: 350000, buyout: 600000 },
];

/** Лоты каталога; время считается от момента запроса, чтобы таймеры были живыми. */
export function mockLots(): LotCard[] {
  return Array.from({ length: 30 }, (_, i) => {
    const s = seeds[i % seeds.length]!;
    const ends = now() + (s.endsInMin + i * 7) * 60_000;
    return {
      id: `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`,
      title: i < seeds.length ? s.title : `${s.title} #${i + 1}`,
      category: s.category,
      status: s.scheduled ? "SCHEDULED" : "ACTIVE",
      preview_url: null,
      artist,
      is_nsfw: Boolean(s.nsfw),
      starting_bid: 50000,
      current_bid: s.bid,
      buyout_price: s.buyout,
      bids_count: s.bid ? 4 : 0,
      starts_at: iso(s.scheduled ? now() + 2 * HOUR : now() - 24 * HOUR),
      ends_at: iso(s.scheduled ? ends + 2 * HOUR : ends),
    };
  });
}

export const mockNotifications = (): Notification[] => [
  {
    id: "55555555-5555-4555-8555-000000000001",
    type: "OUTBID",
    title: "Вашу ставку перебили",
    body: "«Лесной дух»: новая ставка 1 400 ₽. До конца торгов 12 мин.",
    link: "/lot/44444444-4444-4444-8444-000000000000",
    is_read: false,
    created_at: iso(now() - 5 * 60_000),
  },
  {
    id: "55555555-5555-4555-8555-000000000002",
    type: "AUCTION_WON",
    title: "Вы выиграли аукцион",
    body: "«YCH: котик в шляпе» — оплатите до 27.11 14:00, иначе заказ отменится.",
    link: "/checkout/66666666-6666-4666-8666-000000000001",
    is_read: false,
    created_at: iso(now() - HOUR),
  },
  {
    id: "55555555-5555-4555-8555-000000000003",
    type: "STAGE_SUBMITTED",
    title: "Этап загружен",
    body: "Автор загрузил «Финал» по заказу #1042. Проверьте и утвердите или запросите правки.",
    link: "/orders/66666666-6666-4666-8666-000000001042",
    is_read: false,
    created_at: iso(now() - 3 * HOUR),
  },
  {
    id: "55555555-5555-4555-8555-000000000004",
    type: "LOT_APPROVED",
    title: "Лот одобрен",
    body: "«Ночная лиса» прошёл модерацию, торги начнутся 26.11 в 12:00.",
    link: "/lot/44444444-4444-4444-8444-000000000003",
    is_read: true,
    created_at: iso(now() - 26 * HOUR),
  },
];

export const mockOrders = (buyer: UserPublic): OrderSummary[] => [
  {
    id: "66666666-6666-4666-8666-000000001042",
    number: 1042,
    lot: { id: "44444444-4444-4444-8444-000000000001", title: "YCH: котик в шляпе", category: "YCH", preview_url: null },
    status: "IN_PROGRESS",
    cancel_reason_type: null,
    buyer,
    artist,
    amount: 120000,
    service_fee: 6000,
    total: 126000,
    current_stage: { id: "77777777-7777-4777-8777-000000000002", title: "Финал", status: "SUBMITTED" },
    payment_deadline: iso(now() - 48 * HOUR),
    has_review: false,
    created_at: iso(now() - 72 * HOUR),
  },
];

export { artist as mockArtist };
