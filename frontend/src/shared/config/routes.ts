// Маршруты фронтенда (SPEC 6.3). Используйте эти функции вместо строк в компонентах.
export type ArtistTab = "portfolio" | "lots" | "tos" | "reviews";

export const routes = {
  catalog: () => "/",
  lot: (id: string) => `/lot/${id}`,
  artist: (username: string, tab?: ArtistTab) =>
    tab && tab !== "portfolio" ? `/artist/${username}?tab=${tab}` : `/artist/${username}`,
  login: (next?: string) => (next ? `/login?next=${encodeURIComponent(next)}` : "/login"),
  register: () => "/register",
  /** Ссылка из письма подтверждения: /verify-email?token=… (FR-NOT-06). */
  verifyEmail: () => "/verify-email",
  checkout: (orderId: string) => `/checkout/${orderId}`,
  orders: (role?: "artist") => (role ? `/orders?role=${role}` : "/orders"),
  order: (id: string) => `/orders/${id}`,
  myLots: () => "/dashboard/lots",
  newLot: () => "/dashboard/lots/new",
  /** Исправить черновик или отклонённый лот (FR-LOT-03, кнопка «Исправить» на экране 09). */
  editLot: (id: string) => `/dashboard/lots/${id}/edit`,
  profile: () => "/dashboard/profile",
  portfolio: () => "/dashboard/portfolio",
  tos: () => "/dashboard/tos",
  moderation: (tab?: "disputes") => (tab ? `/moderation?tab=${tab}` : "/moderation"),
  notifications: () => "/notifications",
} as const;
