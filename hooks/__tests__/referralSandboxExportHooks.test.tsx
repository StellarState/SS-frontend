import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useReferralProgramme } from "@/hooks/useReferralProgramme";

const referralApi = vi.hoisted(() => ({
  fetchReferralCode: vi.fn(),
  fetchAttributedReferrals: vi.fn(),
  regenerateReferralCode: vi.fn(),
}));

vi.mock("@/lib/api/referrals", () => referralApi);

describe("Referral, sandbox, and data export hooks (#899)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderReferralHook(wallet: string | null) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return renderHook(() => useReferralProgramme(wallet), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    });
  }

  it("handles null wallet without calling API", async () => {
    const { result } = renderReferralHook(null);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.referralCode).toBe("");
    expect(referralApi.fetchReferralCode).not.toHaveBeenCalled();
  });

  it("loads referral code and regenerates on mutation", async () => {
    referralApi.fetchReferralCode.mockResolvedValue({ code: "REF-1" });
    referralApi.fetchAttributedReferrals.mockResolvedValue([]);
    referralApi.regenerateReferralCode.mockResolvedValue({ code: "REF-2" });

    const { result } = renderReferralHook("GABC123");
    await waitFor(() => expect(result.current.referralCode).toBe("REF-1"));

    await act(async () => {
      const next = await result.current.regenerateCode();
      expect(next).toBe("REF-2");
    });
    await waitFor(() => expect(result.current.referralCode).toBe("REF-2"));
  });

  it("surfaces error state when API fails", async () => {
    referralApi.fetchReferralCode.mockRejectedValue(new Error("Network down"));
    referralApi.fetchAttributedReferrals.mockResolvedValue([]);

    const { result } = renderReferralHook("GABC123");
    await waitFor(() => expect(result.current.error).toBe("Network down"));
    expect(result.current.referralCode).toBe("");
  });
});
