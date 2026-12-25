"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { notifyApiError } from "@/lib/apiErrors";
import { I18nextProvider } from "react-i18next";

import { AuthProvider } from "@/context/AuthContext";
import { WalletProvider } from "@/context/WalletContext";
import { NetworkMismatchProvider } from "@/context/NetworkMismatchContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { AccreditationProvider } from "@/context/AccreditationContext";
import { PreferencesProvider } from "@/context/PreferencesContext";
import { PlatformOnboardingTour } from "@/components/onboarding/PlatformOnboardingTour";
import { RateLimitedToast } from "@/components/RateLimitedToast";
import { ConfirmProvider } from "@/hooks/useConfirm";
import dynamic from "next/dynamic";

// msw/browser is not exported for the server bundle (msw v3), so the mock
// bootstrap must never be part of SSR.
const MockApiBootstrap = dynamic(
  () => import("@/components/MockApiBootstrap").then((m) => m.MockApiBootstrap),
  { ssr: false },
);
import { SessionScopeSync } from "@/components/session/SessionScopeSync";
import i18n from "@/src/i18n";
import { markLocalePreferencesReady } from "@/src/i18n/formatting";
import { initSentry, setRouteContext, setWalletNetworkContext } from "@/src/monitoring/sentry";
import { useWallet } from "@/context/WalletContext";
import { usePathname } from "next/navigation";
import { getRawStorageItem, setRawStorageItem } from "@/lib/storage";
import {
  LOCALE_STORAGE_KEY,
  parseLocaleCookie,
  resolveLocale,
  setLocaleCookie,
} from "@/lib/locale";

function SentryContextBridge() {
  const { address, network } = useWallet();
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) {
      setRouteContext(pathname);
    }
  }, [pathname]);

  useEffect(() => {
    setWalletNetworkContext({ address, network });
  }, [address, network]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60 * 1000 },
          mutations: { onError: notifyApiError },
        },
      }),
  );

  useEffect(() => {
    initSentry();
    markLocalePreferencesReady();
    // #875 — cookie (server-rendered lang) wins, then the legacy stored
    // preference, then the browser language; keep all three in sync.
    const locale = resolveLocale({
      cookie: parseLocaleCookie(document.cookie),
      stored: getRawStorageItem(LOCALE_STORAGE_KEY),
      navigatorLanguage: navigator.language,
    });
    if (i18n.language !== locale) {
      void i18n.changeLanguage(locale);
    }
    setRawStorageItem(LOCALE_STORAGE_KEY, locale);
    setLocaleCookie(locale);
    document.documentElement.lang = locale;

    const handleLanguageChanged = (lng: string) => {
      document.documentElement.lang = lng;
      const next = resolveLocale({ cookie: lng });
      setRawStorageItem(LOCALE_STORAGE_KEY, next);
      setLocaleCookie(next);
    };
    i18n.on("languageChanged", handleLanguageChanged);
    return () => {
      i18n.off("languageChanged", handleLanguageChanged);
    };
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <QueryClientProvider client={queryClient}>
          {/* #379: one shared wallet session for the whole app */}
          <WalletProvider>
            <SentryContextBridge />
            {/* #610: global wrong-network detection and transaction guard */}
            <NetworkMismatchProvider>
              <AuthProvider>
                {/* #835: clear user-scoped cache on logout / wallet switch */}
                <SessionScopeSync />
                {/* #437: one shared display currency + live XLM/USD rate */}
                <CurrencyProvider>
                  <AccreditationProvider>
                    <PreferencesProvider>
                      <ConfirmProvider>
                        <MockApiBootstrap>{children}</MockApiBootstrap>
                      </ConfirmProvider>
                      <PlatformOnboardingTour />
                      <RateLimitedToast />
                      <Toaster position="top-right" />
                    </PreferencesProvider>
                  </AccreditationProvider>
                </CurrencyProvider>
              </AuthProvider>
            </NetworkMismatchProvider>
          </WalletProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
