// Маршруты фронтенда (SPEC 6.3). Используйте эти функции вместо строк в компонентах.
export const routes = {
  catalog: () => "/",
  lot: (id: string) => `/lot/${id}`,
  artist: (username: string) => `/artist/${username}`,
  login: (next?: string) => (next ? `/login?next=${encodeURIComponent(next)}` : "/login"),
  register: () => "/register",
  checkout: (orderId: string) => `/checkout/${orderId}`,
  orders: () => "/orders",
  order: (id: string) => `/orders/${id}`,
  myLots: () => "/dashboard/lots",
  newLot: () => "/dashboard/lots/new",
  profile: () => "/dashboard/profile",
  portfolio: () => "/dashboard/portfolio",
  tos: () => "/dashboard/tos",
  moderation: (tab?: "disputes") => (tab ? `/moderation?tab=${tab}` : "/moderation"),
  notifications: () => "/notifications",
} as const;
