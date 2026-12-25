import type { PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DIVIDENDS_QUERY_KEY, useClaimDividendCycleMutation, useInvestorDividends } from "../useDividends";
import { CREDIT_LINE_QUERY_KEY, useCreditLine, useDrawCreditLine } from "../useCreditLine";
import { useExitPreview, useWithdrawCommitmentMutation } from "../useExitPreview";
import { useInstallments } from "../useInstallments";
import { useInvestorPayouts } from "../useInvestorPayouts";

const api = vi.hoisted(() => ({
  fetchInvestorDividends: vi.fn(),
  claimDividendCycle: vi.fn(),
  fetchInvestorPayouts: vi.fn(),
  fetchExitPreview: vi.fn(),
  withdrawCommitment: vi.fn(),
  fetchInstallments: vi.fn(),
  fetchCreditLine: vi.fn(),
  drawCreditLine: vi.fn(),
}));
vi.mock("@/lib/api", () => api);
vi.mock("@/lib/api/installments", () => ({ fetchInstallments: api.fetchInstallments }));
vi.mock("@/lib/api/creditLine", () => ({
  fetchCreditLine: api.fetchCreditLine,
  drawCreditLine: api.drawCreditLine,
  repayCreditLine: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function fixture() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  function wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return { client, wrapper };
}

beforeEach(() => vi.resetAllMocks());

describe("investor and payout hooks", () => {
  it("walks payout cursors and refetches after an error", async () => {
    api.fetchInvestorPayouts
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ has_more: true, next_cursor: "next", payouts: [{ id: "a" }] })
      .mockResolvedValueOnce({ has_more: false, payouts: [{ id: "b" }] });
    const { result } = renderHook(useInvestorPayouts, fixture());
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isError).toBe(true));
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    await act(async () => { await result.current.fetchNextPage(); });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(api.fetchInvestorPayouts.mock.calls).toEqual([[undefined], [undefined], ["next"]]);
    expect(result.current.hasNextPage).toBe(false);
  });

  it("skips installments without an invoice and builds a successful payment schedule", async () => {
    api.fetchInstallments.mockResolvedValue({
      installments: [{ id: "one", dueDate: "2026-12-31", amount: 100, payments: [] }],
      lateInterestApplies: true,
    });
    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => useInstallments(id, new Date("2026-12-20")),
      { ...fixture(), initialProps: { id: null as string | null } },
    );
    expect(api.fetchInstallments).not.toHaveBeenCalled();
    rerender({ id: "invoice" });
    await waitFor(() => expect(result.current.schedule?.totalAmount).toBe(100));
    expect(result.current.lateInterestApplies).toBe(true);
    expect(api.fetchInstallments).toHaveBeenCalledWith("invoice");
  });

  it("distinguishes failed installments from a confirmed empty schedule", async () => {
    api.fetchInstallments.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useInstallments("invoice"), fixture());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.schedule).toBeNull();
  });

  it("skips the exit preview without a wallet and can recover after a failed fetch", async () => {
    api.fetchExitPreview.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ refund: 20 });
    const { result, rerender } = renderHook(
      ({ wallet }: { wallet: string | null }) => useExitPreview("invoice", wallet),
      { ...fixture(), initialProps: { wallet: null as string | null } },
    );
    expect(api.fetchExitPreview).not.toHaveBeenCalled();
    rerender({ wallet: "fixture-wallet" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.data).toEqual({ refund: 20 }));
    expect(api.fetchExitPreview).toHaveBeenLastCalledWith("invoice", "fixture-wallet");
  });

  it("invalidates invoice and portfolio only after withdrawal succeeds", async () => {
    const f = fixture();
    const invalidate = vi.spyOn(f.client, "invalidateQueries");
    api.withdrawCommitment.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ success: true });
    const { result } = renderHook(() => useWithdrawCommitmentMutation("invoice"), f);
    await act(async () => {
      await expect(result.current.mutateAsync({ wallet: "fixture-wallet" })).rejects.toThrow("offline");
    });
    expect(invalidate).not.toHaveBeenCalled();
    await act(async () => { await result.current.mutateAsync({ wallet: "fixture-wallet" }); });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["invoice", "invoice"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["portfolio"] });
  });

  it("loads, reports failure and refetches the credit line, then refreshes after drawing", async () => {
    const f = fixture();
    const invalidate = vi.spyOn(f.client, "invalidateQueries");
    api.fetchCreditLine.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ available: 30 });
    api.drawCreditLine.mockResolvedValue({ available: 25 });
    const { result } = renderHook(() => ({ line: useCreditLine(), draw: useDrawCreditLine() }), f);
    await waitFor(() => expect(result.current.line.isError).toBe(true));
    await act(async () => { await result.current.line.refetch(); });
    await waitFor(() => expect(result.current.line.data).toEqual({ available: 30 }));
    await act(async () => { await result.current.draw.mutateAsync(5); });
    expect(api.drawCreditLine).toHaveBeenCalledWith(5, expect.anything());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: CREDIT_LINE_QUERY_KEY });
  });

  it("reports a dividends query error, refetches and invalidates after claiming", async () => {
    const f = fixture();
    const invalidate = vi.spyOn(f.client, "invalidateQueries");
    api.fetchInvestorDividends.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ dividends: [] });
    api.claimDividendCycle.mockResolvedValue({ success: true });
    const { result } = renderHook(() => ({
      dividends: useInvestorDividends(), claim: useClaimDividendCycleMutation(),
    }), f);
    await waitFor(() => expect(result.current.dividends.isError).toBe(true));
    await act(async () => { await result.current.dividends.refetch(); });
    await waitFor(() => expect(result.current.dividends.data).toEqual({ dividends: [] }));
    await act(async () => { await result.current.claim.mutateAsync("cycle-1"); });
    expect(api.claimDividendCycle).toHaveBeenCalledWith("cycle-1");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: DIVIDENDS_QUERY_KEY });
  });
});
