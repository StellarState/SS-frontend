"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import { type ReactElement, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { AccreditationProvider } from "@/context/AccreditationContext";
import { AuthProvider } from "@/context/AuthContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { NetworkMismatchProvider } from "@/context/NetworkMismatchContext";
import { PreferencesProvider } from "@/context/PreferencesContext";
import { WalletProvider } from "@/context/WalletContext";
import { ConfirmProvider } from "@/hooks/useConfirm";
import i18n from "@/src/i18n";

export interface RenderWithProvidersOptions extends Omit<RenderOptions, "wrapper"> {
  /** Reuse an existing QueryClient instead of creating a fresh test client. */
  queryClient?: QueryClient;
  /** Override the XLM/USD rate fetcher used by `CurrencyProvider`. */
  fetchRate?: () => Promise<number>;
  /** Include `WalletProvider` and `NetworkMismatchProvider` (default: `true`). */
  withWallet?: boolean;
  /** Include `AuthProvider` (default: `true`). */
  withAuth?: boolean;
}

export interface RenderWithProvidersResult extends RenderResult {
  queryClient: QueryClient;
}

const NOOP_ROUTER: AppRouterInstance = {
  back: () => {},
  forward: () => {},
  refresh: () => {},
  push: () => {},
  replace: () => {},
  prefetch: () => {},
};

/** Create a QueryClient configured for deterministic, non-retrying unit tests. */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

/**
 * Render a component or page wrapped in all application providers
 * (`I18nextProvider`, `ThemeProvider`, `QueryClientProvider`, `WalletProvider`,
 * `NetworkMismatchProvider`, `AuthProvider`, `CurrencyProvider`,
 * `AccreditationProvider`, `PreferencesProvider`, and `ConfirmProvider`).
 */
export function renderWithProviders(
  ui: ReactElement,
  options: RenderWithProvidersOptions = {},
): RenderWithProvidersResult {
  const {
    queryClient = createTestQueryClient(),
    fetchRate = async () => 0.12,
    withWallet = true,
    withAuth = true,
    ...renderOptions
  } = options;

  function AllProviders({ children }: { children: ReactNode }) {
    let tree = <ConfirmProvider>{children}</ConfirmProvider>;
    tree = <PreferencesProvider>{tree}</PreferencesProvider>;
    tree = <AccreditationProvider>{tree}</AccreditationProvider>;
    tree = <CurrencyProvider fetchRate={fetchRate}>{tree}</CurrencyProvider>;

    if (withAuth) {
      tree = <AuthProvider>{tree}</AuthProvider>;
    }

    if (withWallet) {
      tree = (
        <WalletProvider>
          <NetworkMismatchProvider>{tree}</NetworkMismatchProvider>
        </WalletProvider>
      );
    }

    return (
      <AppRouterContext.Provider value={NOOP_ROUTER}>
        <I18nextProvider i18n={i18n}>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
            <QueryClientProvider client={queryClient}>{tree}</QueryClientProvider>
          </ThemeProvider>
        </I18nextProvider>
      </AppRouterContext.Provider>
    );
  }

  const result = render(ui, { wrapper: AllProviders, ...renderOptions });
  return { ...result, queryClient };
}
