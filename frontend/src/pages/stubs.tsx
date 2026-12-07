// Экраны следующих этапов (PLAN.md). Каждый заменяется настоящей страницей на своём этапе.
import { StubPage } from "./StubPage";

export const CheckoutPage = () => (
  <StubPage title="Вы выиграли лот — оформите заказ" stage="Ф5" screen="06_checkout" requirements="FR-ORD-02, FR-PAY-06" />
);
export const OrdersPage = () => <StubPage title="Мои заказы" stage="Ф5" screen="07_orders" requirements="FR-ORD-*" />;
export const OrderPage = () => <StubPage title="Заказ" stage="Ф5" screen="08_order" requirements="FR-ORD-04…12" />;
export const MyLotsPage = () => <StubPage title="Мои лоты" stage="Ф4" screen="09_my_lots" requirements="FR-LOT-03" />;
export const NewLotPage = () => <StubPage title="Новый лот" stage="Ф4" screen="10_new_lot" requirements="FR-LOT-01/02, FR-AUTH-03" />;
export const PortfolioPage = () => <StubPage title="Портфолио" stage="Ф4" screen="12_portfolio" requirements="FR-PROF-02" />;
export const TosPage = () => <StubPage title="Условия (ToS)" stage="Ф4" screen="13_tos" requirements="FR-PROF-04" />;
export const ModerationPage = () => (
  <StubPage title="Модерация" stage="Ф6" screen="14_moderation, 16_moderation_dispute" requirements="FR-AUTH-04, FR-ORD-12" />
);
export const NotificationsPage = () => (
  <StubPage title="Уведомления" stage="Ф6" screen="15_notifications" requirements="FR-NOT-01, FR-NOT-05" />
);
