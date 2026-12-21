import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Providers } from "@/components/providers";
import { AppErrorBoundary } from "@/components/ErrorBoundary";
import { Navbar, Footer, SkipLinks, RouteFocus } from "@/components/layout";
import { MobileNav } from "@/components/layout/MobileNav";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { NetworkBanner } from "@/components/network/NetworkBanner";
import { EscapeBanner } from "@/components/escape/EscapeBanner";
import { buildPreferencesScript } from "@/lib/preferences-script";
import { LOCALE_COOKIE, LOCALE_METADATA, resolveLocale } from "@/lib/locale";
import { WebVitalsReporter } from "@/components/monitoring/WebVitalsReporter";
import "./globals.css";

/** Page metadata follows the locale cookie (#875). */
export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveLocale({
    cookie: (await cookies()).get(LOCALE_COOKIE)?.value,
  });
  return LOCALE_METADATA[locale];
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // #875 — lang is set on the server from the locale cookie so it is
  // correct on first load, with no flash or hydration mismatch.
  const locale = resolveLocale({
    cookie: (await cookies()).get(LOCALE_COOKIE)?.value,
  });
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* #650/#651 — apply stored display preferences before first paint so
            there is no layout shift. Built from a pure, unit-tested builder. */}
        <script dangerouslySetInnerHTML={{ __html: buildPreferencesScript() }} />
      </head>
      <body>
        <TooltipProvider>
          <Providers>
            {/* #879: Core Web Vitals from production browsers to monitoring */}
            <WebVitalsReporter />
            {/* #652: the skip links must be the first Tab stop on every route. */}
            <SkipLinks />
            <RouteFocus />
            {/* #443 — shown on every page while the testnet is selected */}
            <NetworkBanner />
            {/* #592 — protocol pause / escape hatch countdown */}
            <EscapeBanner />
            <Navbar />
            {children}
            <Footer />
            <Toaster />
          </Providers>
        </TooltipProvider>
      </body>
    </html>
  );
}
