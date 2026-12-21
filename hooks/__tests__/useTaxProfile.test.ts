import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import {
  useTaxProfile,
  maskTaxId,
  getCountryHelpText,
  getDefaultFormForCountry,
  TAX_STORAGE_KEY,

} from "@/hooks/useTaxProfile";

const { fetchTaxProfile, saveTaxProfileToServer, deleteTaxProfile } = vi.hoisted(() => ({
  fetchTaxProfile: vi.fn(),
  saveTaxProfileToServer: vi.fn(),
  deleteTaxProfile: vi.fn(),
}));
vi.mock("@/lib/api/taxProfile", () => ({
  fetchTaxProfile: (...args: unknown[]) => fetchTaxProfile(...args),
  saveTaxProfileToServer: (...args: unknown[]) => saveTaxProfileToServer(...args),
  deleteTaxProfile: (...args: unknown[]) => deleteTaxProfile(...args),
}));


describe("useTaxProfile & Tax Utilities (Issue #759)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("maskTaxId", () => {
    it("returns empty string for empty input", () => {
      expect(maskTaxId("")).toBe("");
      expect(maskTaxId("   ")).toBe("");
    });

    it("masks short numbers with 4 bullets", () => {
      expect(maskTaxId("123")).toBe("••••");
      expect(maskTaxId("1234")).toBe("••••");
    });

    it("masks standard TIN showing only the last 4 characters", () => {
      expect(maskTaxId("123456789")).toBe("••••••6789");
      expect(maskTaxId("12-3456789")).toBe("••••••6789");
      expect(maskTaxId("DE123456789")).toBe("••••••6789");
    });
  });

  describe("getCountryHelpText & getDefaultFormForCountry", () => {
    it("suggests W-9 for United States", () => {
      expect(getDefaultFormForCountry("US")).toBe("W-9");
      expect(getDefaultFormForCountry("United States")).toBe("W-9");
      expect(getCountryHelpText("US")).toContain("W-9");
    });

    it("suggests W-8BEN for foreign countries", () => {
      expect(getDefaultFormForCountry("Germany")).toBe("W-8BEN");
      expect(getDefaultFormForCountry("UK")).toBe("W-8BEN");
      expect(getCountryHelpText("Germany")).toContain("W-8BEN");
    });
  });

function serverProfile(status: string) {
  return {
    country: "United States",
    maskedTin: "••••••6789",
    formType: "W-9",
    certified: true,
    status,
    submittedAt: "2026-12-20T00:00:00.000Z",
    verifiedAt: status === "verified" ? "2026-12-20T01:00:00.000Z" : undefined,
  };
}

  describe("useTaxProfile hook (#819)", () => {
    beforeEach(() => {
      fetchTaxProfile.mockReset().mockResolvedValue(null);
      saveTaxProfileToServer.mockReset();
      deleteTaxProfile.mockReset().mockResolvedValue(undefined);
    });

    it("initializes missing, clears legacy browser storage, reads server", async () => {
      localStorage.setItem(TAX_STORAGE_KEY, JSON.stringify({ maskedTin: "old" }));
      const { result } = renderHook(() => useTaxProfile());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));
      expect(result.current.status).toBe("missing");
      expect(result.current.canClaimPayout).toBe(false);
      expect(localStorage.getItem(TAX_STORAGE_KEY)).toBeNull();
      expect(fetchTaxProfile).toHaveBeenCalled();
    });

    it.each(["pending", "verified", "rejected"] as const)(
      "reflects server status %s and cannot change it locally",
      async (status) => {
        fetchTaxProfile.mockResolvedValue(serverProfile(status));
        const { result } = renderHook(() => useTaxProfile());
        await waitFor(() => expect(result.current.status).toBe(status));
        expect(result.current.isVerified).toBe(status === "verified");
        expect(result.current.isRejected).toBe(status === "rejected");
        expect("verifyTaxProfile" in result.current).toBe(false);
        expect(localStorage.getItem(TAX_STORAGE_KEY)).toBeNull();
      },
    );

    it("validates required fields before calling the server", async () => {
      const { result } = renderHook(() => useTaxProfile());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));
      await expect(
        result.current.saveTaxProfile({ country: "", tin: "1", formType: "W-9", certified: true }),
      ).rejects.toThrow("Country of tax residence is required");
      await expect(
        result.current.saveTaxProfile({ country: "US", tin: "", formType: "W-9", certified: true }),
      ).rejects.toThrow("Tax Identification Number (TIN) is required");
      await expect(
        result.current.saveTaxProfile({ country: "US", tin: "1", formType: "W-9", certified: false }),
      ).rejects.toThrow("You must certify");
      expect(saveTaxProfileToServer).not.toHaveBeenCalled();
    });

    it("saves to the server and stores nothing in the browser", async () => {
      saveTaxProfileToServer.mockResolvedValue(serverProfile("pending"));
      const { result } = renderHook(() => useTaxProfile());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));
      await act(async () => {
        await result.current.saveTaxProfile({
          country: "United States",
          tin: "123456789",
          formType: "W-9",
          certified: true,
        });
      });
      expect(saveTaxProfileToServer).toHaveBeenCalledWith({
        country: "United States",
        tin: "123456789",
        formType: "W-9",
        certified: true,
      });
      expect(result.current.status).toBe("pending");
      expect(result.current.profile?.maskedTin).toBe("••••••6789");
      expect(localStorage.getItem(TAX_STORAGE_KEY)).toBeNull();
    });

    it("resets via the server", async () => {
      fetchTaxProfile.mockResolvedValue(serverProfile("verified"));
      const { result } = renderHook(() => useTaxProfile());
      await waitFor(() => expect(result.current.status).toBe("verified"));
      await act(async () => {
        await result.current.resetTaxProfile();
      });
      expect(deleteTaxProfile).toHaveBeenCalled();
      expect(result.current.status).toBe("missing");
      expect(result.current.profile).toBeNull();
    });
  });
});
