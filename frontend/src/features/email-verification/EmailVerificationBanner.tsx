import { useLocation } from "react-router";
import { useSession } from "@/entities/session";
import { routes } from "@/shared/config/routes";

/**
 * Напоминание о неподтверждённом email (FR-NOT-06): пока адрес не подтверждён, письма не отправляются,
 * а на сайте показывается эта плашка. На самой странице подтверждения не показывается.
 */
export function EmailVerificationBanner() {
  const { user } = useSession();
  const { pathname } = useLocation();
  if (!user || user.email_verified || pathname === routes.verifyEmail()) return null;

  return (
    <div role="status" className="border-b border-warning-border bg-warning-bg">
      <p className="mx-auto max-w-container px-(--page-padding) py-2.5 text-sm text-text">
        <span className="font-semibold">Подтвердите email.</span> Мы отправили ссылку на{" "}
        <span className="font-medium">{user.email}</span>. Пока адрес не подтверждён, письма о ставках и заказах не
        приходят — уведомления видны только на сайте.
      </p>
    </div>
  );
}
