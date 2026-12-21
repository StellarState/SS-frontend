import { describe, it, expect, vi, beforeEach } from "vitest";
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

  it("handles null wallet without calling API", async () => {
    const { result } = renderHook(() => useReferralProgramme(null));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.referralCode).toBe("");
    expect(referralApi.fetchReferralCode).not.toHaveBeenCalled();
  });

  it("loads referral code and regenerates on mutation", async () => {
    referralApi.fetchReferralCode.mockResolvedValue({ code: "REF-1" });
    referralApi.fetchAttributedReferrals.mockResolvedValue([]);
    referralApi.regenerateReferralCode.mockResolvedValue({ code: "REF-2" });

    const { result } = renderHook(() => useReferralProgramme("GABC123"));
    await waitFor(() => expect(result.current.referralCode).toBe("REF-1"));

    await act(async () => {
      const next = await result.current.regenerateCode();
      expect(next).toBe("REF-2");
    });
    expect(result.current.referralCode).toBe("REF-2");
  });

  it("surfaces error state when API fails", async () => {
    referralApi.fetchReferralCode.mockRejectedValue(new Error("Network down"));
    referralApi.fetchAttributedReferrals.mockResolvedValue([]);

    const { result } = renderHook(() => useReferralProgramme("GABC123"));
    await waitFor(() => expect(result.current.error).toBe("Network down"));
    expect(result.current.referralCode).toBe("");
  });
});
