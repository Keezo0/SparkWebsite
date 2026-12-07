import { Outlet, ScrollRestoration } from "react-router";
import { EmailVerificationBanner } from "@/features/email-verification/EmailVerificationBanner";
import { Header } from "./Header";

export function RootLayout() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-70 focus:rounded-button focus:bg-surface focus:px-4 focus:py-2 focus:shadow-popover"
      >
        Перейти к содержимому
      </a>
      <Header />
      <EmailVerificationBanner />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-container px-(--page-padding) py-8 outline-none">
        <Outlet />
      </main>
      <ScrollRestoration />
    </>
  );
}
