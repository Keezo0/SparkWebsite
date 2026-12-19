// Маршруты (SPEC 6.3).
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import { ArtistPage } from "@/pages/artist/ArtistPage";
import { CatalogPage } from "@/pages/catalog/CatalogPage";
import { CheckoutPage } from "@/pages/checkout/CheckoutPage";
import { EditLotPage, NewLotPage } from "@/pages/dashboard/lots/LotFormPage";
import { MyLotsPage } from "@/pages/dashboard/lots/MyLotsPage";
import { PortfolioPage } from "@/pages/dashboard/portfolio/PortfolioPage";
import { ProfilePage } from "@/pages/dashboard/profile/ProfilePage";
import { TosPage } from "@/pages/dashboard/tos/TosPage";
import { LoginPage } from "@/pages/login/LoginPage";
import { ModerationPage } from "@/pages/moderation/ModerationPage";
import { NotificationsPage } from "@/pages/notifications/NotificationsPage";
import { LotPage } from "@/pages/lot/LotPage";
import { OrderPage } from "@/pages/order/OrderPage";
import { OrdersPage } from "@/pages/orders/OrdersPage";
import { RegisterPage } from "@/pages/register/RegisterPage";
import { ErrorPage } from "@/pages/system/ErrorPage";
import { NotFoundPage } from "@/pages/system/NotFoundPage";
import { UiKitPage } from "@/pages/ui-kit/UiKitPage";
import { VerifyEmailPage } from "@/pages/verify-email/VerifyEmailPage";
import { DashboardLayout } from "../layout/DashboardLayout";
import { RootLayout } from "../layout/RootLayout";
import { RequireAuth, RequireGuest, RequireModerator } from "./guards";

export const routeObjects: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <ErrorPage />,
    children: [
      {
        errorElement: <ErrorPage />,
        children: [
          // Все
          { index: true, element: <CatalogPage /> },
          { path: "lot/:id", element: <LotPage /> },
          { path: "artist/:username", element: <ArtistPage /> },
          // Ссылка из письма подтверждения (FR-NOT-06) — открывается и гостем, и вошедшим.
          { path: "verify-email", element: <VerifyEmailPage /> },

          // Гость
          {
            element: <RequireGuest />,
            children: [
              { path: "login", element: <LoginPage /> },
              { path: "register", element: <RegisterPage /> },
            ],
          },

          // Вошедший пользователь (Клиент / Автор / участник заказа)
          {
            element: <RequireAuth />,
            children: [
              { path: "checkout/:orderId", element: <CheckoutPage /> },
              { path: "orders", element: <OrdersPage /> },
              { path: "orders/:id", element: <OrderPage /> },
              { path: "notifications", element: <NotificationsPage /> },
              {
                path: "dashboard",
                element: <DashboardLayout />,
                children: [
                  { index: true, element: <Navigate to="lots" replace /> },
                  { path: "lots", element: <MyLotsPage /> },
                  { path: "lots/new", element: <NewLotPage /> },
                  { path: "lots/:id/edit", element: <EditLotPage /> },
                  { path: "profile", element: <ProfilePage /> },
                  { path: "portfolio", element: <PortfolioPage /> },
                  { path: "tos", element: <TosPage /> },
                ],
              },
            ],
          },

          // Модератор
          {
            element: <RequireModerator />,
            children: [{ path: "moderation", element: <ModerationPage /> }],
          },

          // Витрина компонентов — только в разработке
          ...(import.meta.env.DEV ? [{ path: "ui", element: <UiKitPage /> }] : []),

          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(routeObjects);
}
