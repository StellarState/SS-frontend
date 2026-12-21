import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";

const walletState: { address: string | null; isInitializing: boolean } = {
  address: null,
  isInitializing: false,
};

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => walletState,
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@stellar/freighter-api", () => ({
  isConnected: vi.fn(),
  requestAccess: vi.fn(),
  getPublicKey: vi.fn(),
  signTransaction: vi.fn(),
}));

import {
  ANONYMOUS_SCOPE,
  getSessionEpoch,
  isCurrentSession,
  isPublicQueryKey,
  onSessionReset,
  resetUserSession,
  userScopedKey,
} from "../sessionScope";
import { STORAGE_KEYS } from "../storage";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { SessionScopeSync } from "@/components/session/SessionScopeSync";
import { useSessionAccount } from "@/hooks/useSessionAccount";

const ALICE = "GALICE";
const BOB = "GBOB";

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

function seed(client: QueryClient) {
  client.setQueryData(["invoices"], { items: ["public-invoice"] });
  client.setQueryData(["secondary-market", "listings"], ["public-listing"]);
  client.setQueryData(["secondary-market", "my-listings"], ["alice-listing"]);
  client.setQueryData(["portfolio", ALICE], { total: 100 });
  client.setQueryData(["kyc-status", ALICE], { status: "approved" });
}

describe("lib/sessionScope", () => {
  beforeEach(() => {
    walletState.address = null;
    walletState.isInitializing = false;
    window.localStorage.clear();
  });

  describe("query key helpers", () => {
    it("appends the account to user-scoped keys", () => {
      expect(userScopedKey(["portfolio"] as const, ALICE)).toEqual(["portfolio", ALICE]);
      expect(userScopedKey(["portfolio"] as const, null)).toEqual(["portfolio", ANONYMOUS_SCOPE]);
    });

    it("classifies public and user-scoped keys", () => {
      expect(isPublicQueryKey(["invoices"])).toBe(true);
      expect(isPublicQueryKey(["secondary-market", "listings"])).toBe(true);
      expect(isPublicQueryKey(["secondary-market", "my-listings"])).toBe(false);
      expect(isPublicQueryKey(["portfolio", ALICE])).toBe(false);
      expect(isPublicQueryKey([42])).toBe(false);
    });
  });

  describe("resetUserSession", () => {
    it("removes user data and keeps public marketplace data", () => {
      const client = makeClient();
      seed(client);

      resetUserSession(client);

      expect(client.getQueryData(["invoices"])).toEqual({ items: ["public-invoice"] });
      expect(client.getQueryData(["secondary-market", "listings"])).toEqual(["public-listing"]);
      expect(client.getQueryData(["secondary-market", "my-listings"])).toBeUndefined();
      expect(client.getQueryData(["portfolio", ALICE])).toBeUndefined();
      expect(client.getQueryData(["kyc-status", ALICE])).toBeUndefined();
    });

    it("cancels in-flight user queries", async () => {
      const client = makeClient();
      let aborted = false;
      void client.fetchQuery({
        queryKey: ["portfolio", ALICE],
        queryFn: ({ signal }) =>
          new Promise((_, reject) => {
            signal.addEventListener("abort", () => {
              aborted = true;
              reject(new Error("aborted"));
            });
          }),
      }).catch(() => {});

      resetUserSession(client);
      await waitFor(() => expect(aborted).toBe(true));
    });

    it("clears per-account storage and drafts", () => {
      window.localStorage.setItem(STORAGE_KEYS.taxProfile, "{}");
      window.localStorage.setItem("ss_wallet_recovery_draft", "{}");
      window.localStorage.setItem(STORAGE_KEYS.preferences, "{}");

      resetUserSession(makeClient());

      expect(window.localStorage.getItem(STORAGE_KEYS.taxProfile)).toBeNull();
      expect(window.localStorage.getItem("ss_wallet_recovery_draft")).toBeNull();
      // Device preferences are not account data.
      expect(window.localStorage.getItem(STORAGE_KEYS.preferences)).toBe("{}");
    });

    it("bumps the session epoch and notifies listeners", () => {
      const epoch = getSessionEpoch();
      const listener = vi.fn();
      const unsubscribe = onSessionReset(listener);

      resetUserSession(makeClient());

      expect(isCurrentSession(epoch)).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);
      unsubscribe();
      resetUserSession(makeClient());
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  describe("logout", () => {
    it("clears cached user data so nothing renders after logout", () => {
      const client = makeClient();
      seed(client);
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={client}>
          <AuthProvider>{children}</AuthProvider>
        </QueryClientProvider>
      );
      const { result } = renderHook(() => useAuth(), { wrapper });

      act(() => result.current.logout());

      expect(client.getQueryData(["portfolio", ALICE])).toBeUndefined();
      expect(client.getQueryData(["invoices"])).toEqual({ items: ["public-invoice"] });
    });
  });

  describe("wallet switching", () => {
    function PortfolioView() {
      const account = useSessionAccount();
      const { data } = useQuery({
        queryKey: userScopedKey(["portfolio"] as const, account),
        queryFn: () => pending[account ?? ""].promise,
      });
      return <div data-testid="portfolio">{data ? `${data.owner}` : "loading"}</div>;
    }

    type Deferred = { promise: Promise<{ owner: string }>; resolve: (v: { owner: string }) => void };
    let pending: Record<string, Deferred>;
    function deferred(): Deferred {
      let resolve!: Deferred["resolve"];
      const promise = new Promise<{ owner: string }>((r) => {
        resolve = r;
      });
      return { promise, resolve };
    }

    function App({ client }: { client: QueryClient }) {
      return (
        <QueryClientProvider client={client}>
          <AuthProvider>
            <SessionScopeSync />
            <PortfolioView />
          </AuthProvider>
        </QueryClientProvider>
      );
    }

    it("loads data for the new address only and ignores late old responses", async () => {
      pending = { [ALICE]: deferred(), [BOB]: deferred() };
      const client = makeClient();
      walletState.address = ALICE;
      const { rerender } = render(<App client={client} />);
      expect(screen.getByTestId("portfolio")).toHaveTextContent("loading");

      // Switch before Alice's request settles.
      walletState.address = BOB;
      rerender(<App client={client} />);

      // Alice's late response arrives after the switch.
      await act(async () => {
        pending[ALICE].resolve({ owner: ALICE });
      });
      expect(screen.getByTestId("portfolio")).toHaveTextContent("loading");

      await act(async () => {
        pending[BOB].resolve({ owner: BOB });
      });
      await waitFor(() => expect(screen.getByTestId("portfolio")).toHaveTextContent(BOB));
      expect(client.getQueryData(["portfolio", ALICE])).toBeUndefined();
    });

    it("drops the previous account's cache when the wallet changes", async () => {
      const client = makeClient();
      seed(client);
      pending = { [ALICE]: deferred(), [BOB]: deferred() };
      walletState.address = ALICE;
      const { rerender } = render(<App client={client} />);

      walletState.address = BOB;
      rerender(<App client={client} />);

      await waitFor(() => expect(client.getQueryData(["kyc-status", ALICE])).toBeUndefined());
      expect(client.getQueryData(["invoices"])).toEqual({ items: ["public-invoice"] });
    });
  });
});
