import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InvestmentPosition } from "@/lib/portfolio";
import { useVestingSchedules } from "../useVesting";

const mocks = vi.hoisted(() => ({
  fetchVestingSchedule: vi.fn(),
  claimVestedKeys: vi.fn(),
}));

vi.mock("@/lib/api/creatorKeys", () => ({
  fetchVestingSchedule: mocks.fetchVestingSchedule,
  claimVestedKeys: mocks.claimVestedKeys,
}));
vi.mock("@/lib/api/creatorKeysGovernance", () => ({
  fetchVestingSchedule: mocks.fetchVestingSchedule,
  claimVestedKeys: mocks.claimVestedKeys,
}));

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useVestingSchedules", () => {
  beforeEach(() => {
    mocks.fetchVestingSchedule.mockReset();
  });

  it("stays disabled when no held key ids exist", () => {
    const { result } = renderHook(() => useVestingSchedules([], "GWALLET"), {
      wrapper: createWrapper(),
    });
    expect(result.current.fetchStatus).toBe("idle");
    expect(mocks.fetchVestingSchedule).not.toHaveBeenCalled();
  });

  it("fetches schedules for held key ids and filters nulls", async () => {
    mocks.fetchVestingSchedule
      .mockResolvedValueOnce({ key_id: "key-1", total_amount: "100" })
      .mockResolvedValueOnce(null);

    const positions = [
      { key_id: "key-1", quantity: 1 },
      { key_id: "key-2", quantity: 2 },
    ] as InvestmentPosition[];

    const { result } = renderHook(
      () => useVestingSchedules(positions, "GWALLET"),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
  });
});
