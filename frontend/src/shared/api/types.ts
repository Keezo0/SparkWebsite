// Короткие имена для схем из сгенерированного schema.d.ts (руками schema.d.ts не править: npm run gen:api).
import type { components } from "./schema";

type S = components["schemas"];

export type ApiErrorBody = S["Error"];
export type ErrorCode = S["ErrorCode"];
export type Money = S["Money"];

export type LotStatus = S["LotStatus"];
export type LotCategory = S["LotCategory"];
export type LotSort = S["LotSort"];
export type OrderStatus = S["OrderStatus"];
export type StageStatus = S["StageStatus"];
export type DisputeStatus = S["DisputeStatus"];
export type TransactionType = S["TransactionType"];
export type NotificationType = S["NotificationType"];

export type Me = S["Me"];
export type UserPublic = S["UserPublic"];
export type ArtistProfile = S["ArtistProfile"];
export type AuthResponse = S["AuthResponse"];
export type LotCard = S["LotCard"];
export type LotDetail = S["LotDetail"];
export type LotPage = S["LotPage"];
export type Bid = S["Bid"];
export type OrderSummary = S["OrderSummary"];
export type OrderDetail = S["OrderDetail"];
export type Notification = S["Notification"];
export type NotificationPage = S["NotificationPage"];
export type RealtimeEvent = S["RealtimeEvent"];

export const LOT_CATEGORIES = ["ADOPT", "YCH", "COMMISSION"] as const satisfies readonly LotCategory[];
