import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useSuitabilityTier } from "@/hooks/useSuitabilityTier";

const suitabilityApi = vi.hoisted(() => ({
  fetchSuitabilityAssessment: vi.fn(),
  submitSuitabilityAssessment: vi.fn(),
}));

vi.mock("@/lib/api/suitability", () => suitabilityApi);

describe("Shared data and interface hooks (#900)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads suitability tier on success and handles unmount cleanly", async () => {
    suitabilityApi.fetchSuitabilityAssessment.mockResolvedValue({
      tier: "BALANCED",
      expiresAt: "2099-01-01T00:00:00.000Z",
    });

    const { result, unmount } = renderHook(() => useSuitabilityTier());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.tier).toBe("BALANCED");
    expect(result.current.expired).toBe(false);
    unmount();
  });

  it("handles fetch failure and sets submitError when submit rejects", async () => {
    suitabilityApi.fetchSuitabilityAssessment.mockRejectedValue(
      new Error("Unavailable"),
    );
    suitabilityApi.submitSuitabilityAssessment.mockRejectedValue(
      new Error("Save failed"),
    );

    const { result } = renderHook(() => useSuitabilityTier());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.tier).toBeNull();

    await act(async () => {
      await expect(result.current.submitAssessment({} as never)).rejects.toThrow(
        "Save failed",
      );
    });
    expect(result.current.submitError).toMatch(/Could not save your risk profile/i);
  });
});
