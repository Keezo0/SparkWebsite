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
export type RegisterRequest = S["RegisterRequest"];
export type UpdateMeRequest = S["UpdateMeRequest"];
export type AvailabilityStatus = S["AvailabilityStatus"];
export type ContentFilter = S["ContentFilter"];
export type TosVersion = S["TosVersion"];
export type TosRights = S["TosRights"];
export type PortfolioItem = S["PortfolioItem"];
export type Review = S["Review"];
export type StalePriceDetails = S["StalePriceDetails"];
export type LotCard = S["LotCard"];
export type LotDetail = S["LotDetail"];
export type LotPage = S["LotPage"];
export type Bid = S["Bid"];
export type LotInput = S["LotInput"];
export type MyLot = S["MyLot"];
export type ModerationLot = S["ModerationLot"];
export type TosInput = S["TosInput"];
export type PortfolioItemInput = S["PortfolioItemInput"];
export type PortfolioItemPatch = S["PortfolioItemPatch"];
export type FileRef = S["FileRef"];
export type FilePurpose = S["FilePurpose"];
export type OrderRole = S["OrderRole"];
export type OrderCancelReason = S["OrderCancelReason"];
export type OrderSummary = S["OrderSummary"];
export type OrderDetail = S["OrderDetail"];
export type OrderEvent = S["OrderEvent"];
export type Stage = S["Stage"];
export type StageRef = S["StageRef"];
export type StageRevision = S["StageRevision"];
export type Brief = S["Brief"];
export type BriefInput = S["BriefInput"];
export type Dispute = S["Dispute"];
export type DisputeQueueItem = S["DisputeQueueItem"];
export type DisputeDecision = S["DisputeDecision"];
export type ReviewInput = S["ReviewInput"];
export type Notification = S["Notification"];
export type NotificationPage = S["NotificationPage"];
export type RealtimeEvent = S["RealtimeEvent"];

export const LOT_CATEGORIES = ["ADOPT", "YCH", "COMMISSION"] as const satisfies readonly LotCategory[];
