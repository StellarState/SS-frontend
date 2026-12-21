import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  useBatchClaimSettlement,
  useClaimSettlement,
} from "@/hooks/useSettlements";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn() },
}));

vi.mock("@/context/AuthContext", () => ({
  useOptionalAuth: () => null,
}));

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function headerOf(call: unknown[]): string | undefined {
  const init = call[1] as { headers: Record<string, string> };
  return init.headers["Idempotency-Key"];
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("claim duplicate submissions (#880)", () => {
  it("sends one claim request on rapid repeated mutate calls", async () => {
    let release!: (v: unknown) => void;
    const fetchMock = vi.fn(
      () => new Promise((r) => { release = r; }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useClaimSettlement(), { wrapper });
    result.current.mutate("inv-1");
    result.current.mutate("inv-1");
    result.current.mutate("inv-1");

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(result.current.isPending).toBe(true);
    expect(headerOf(fetchMock.mock.calls[0])).toBeTruthy();

    release(respond(200, { tx_hash: "abc" }));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("recovers after failure, reuses the key on retry, then rotates it after success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(500, { message: "boom" }))
      .mockResolvedValue(respond(200, { tx_hash: "abc" }));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useClaimSettlement(), { wrapper });
    result.current.mutate("inv-1");
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.isPending).toBe(false);

    result.current.mutate("inv-1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    result.current.mutate("inv-1");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

    const keys = fetchMock.mock.calls.map(headerOf);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("sends one batch-claim request on rapid repeated mutate calls, with a key", async () => {
    let release!: (v: unknown) => void;
    const fetchMock = vi.fn(
      () => new Promise((r) => { release = r; }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useBatchClaimSettlement(), { wrapper });
    result.current.mutate(["inv-1", "inv-2"]);
    result.current.mutate(["inv-1", "inv-2"]);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(headerOf(fetchMock.mock.calls[0])).toBeTruthy();

    release(respond(200, { tx_hashes: ["a", "b"] }));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
