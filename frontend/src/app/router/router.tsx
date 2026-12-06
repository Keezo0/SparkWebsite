// Маршруты (SPEC 6.3). Экраны следующих этапов пока — заглушки из pages/stubs.
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import { CatalogPage } from "@/pages/catalog/CatalogPage";
import { LoginPage } from "@/pages/login/LoginPage";
import * as Stub from "@/pages/stubs";
import { ErrorPage } from "@/pages/system/ErrorPage";
import { NotFoundPage } from "@/pages/system/NotFoundPage";
import { UiKitPage } from "@/pages/ui-kit/UiKitPage";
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
          { path: "lot/:id", element: <Stub.LotPage /> },
          { path: "artist/:username", element: <Stub.ArtistPage /> },

          // Гость
          {
            element: <RequireGuest />,
            children: [
              { path: "login", element: <LoginPage /> },
              { path: "register", element: <Stub.RegisterPage /> },
            ],
          },

          // Вошедший пользователь (Клиент / Автор / участник заказа)
          {
            element: <RequireAuth />,
            children: [
              { path: "checkout/:orderId", element: <Stub.CheckoutPage /> },
              { path: "orders", element: <Stub.OrdersPage /> },
              { path: "orders/:id", element: <Stub.OrderPage /> },
              { path: "notifications", element: <Stub.NotificationsPage /> },
              {
                path: "dashboard",
                element: <DashboardLayout />,
                children: [
                  { index: true, element: <Navigate to="lots" replace /> },
                  { path: "lots", element: <Stub.MyLotsPage /> },
                  { path: "lots/new", element: <Stub.NewLotPage /> },
                  { path: "profile", element: <Stub.ProfilePage /> },
                  { path: "portfolio", element: <Stub.PortfolioPage /> },
                  { path: "tos", element: <Stub.TosPage /> },
                ],
              },
            ],
          },

          // Модератор
          {
            element: <RequireModerator />,
            children: [{ path: "moderation", element: <Stub.ModerationPage /> }],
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
