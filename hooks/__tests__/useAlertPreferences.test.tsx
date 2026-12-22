import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAlertPreferences } from "../useAlertPreferences";

const mocks = vi.hoisted(() => ({
  address: "GWALLET" as string | null,
  isConnected: true,
  fetchAlertPreferences: vi.fn(),
  setAlertPreferences: vi.fn(),
}));

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => ({ address: mocks.address, isConnected: mocks.isConnected }),
}));

vi.mock("@/lib/api/notifications", () => ({
  fetchAlertPreferences: mocks.fetchAlertPreferences,
  setAlertPreferences: mocks.setAlertPreferences,
}));

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useAlertPreferences", () => {
  beforeEach(() => {
    mocks.address = "GWALLET";
    mocks.isConnected = true;
    mocks.fetchAlertPreferences.mockReset();
    mocks.setAlertPreferences.mockReset();
  });

  it("does not query when wallet is disconnected", () => {
    mocks.isConnected = false;
    mocks.address = null;
    renderHook(() => useAlertPreferences(), { wrapper: createWrapper() });
    expect(mocks.fetchAlertPreferences).not.toHaveBeenCalled();
  });

  it("loads and normalizes alert preferences when connected", async () => {
    mocks.fetchAlertPreferences.mockResolvedValueOnce({
      maturity_reminder_days: 7,
    });
    const { result } = renderHook(() => useAlertPreferences(), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(mocks.fetchAlertPreferences).toHaveBeenCalledWith("GWALLET"));
    expect(result.current.maturityReminderDays).toBeDefined();
  });
});
