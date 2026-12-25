import { describe, it, expect } from "vitest";
import {
  formatXLM,
  formatXlm,
  formatUsdc,
  formatAsset,
  assetDecimals,
  formatCurrency,
  formatPercent,
  formatNumber,
  formatDate,
  formatDateShort,
  formatDateTime,
  formatDateWithTimeZone,
  formatDeadline,
  ASSET_DECIMALS,
  DEFAULT_LOCALE,
  DEFAULT_TIME_ZONE,
} from "../format";

describe("centralized format helpers (#840)", () => {
  it("formatXLM matches existing behaviour", () => {
    expect(formatXLM(10000)).toBe("10,000.00 XLM");
    expect(formatXlm(0.5)).toBe("0.50 XLM");
  });

  it("formatUsdc formats with 2 decimals", () => {
    expect(formatUsdc(12.5)).toBe("12.50 USDC");
  });

  it("formatAsset uses per-asset decimals", () => {
    expect(formatAsset(1000, "XLM")).toBe("1,000.00 XLM");
    expect(ASSET_DECIMALS.XLM).toBe(2);
    expect(assetDecimals("usdc")).toBe(2);
    expect(assetDecimals("UNKNOWN")).toBe(2);
  });

  it("formatCurrency formats USD", () => {
    expect(formatCurrency(1234.5)).toContain("1,234.50");
  });

  it("formatPercent formats value", () => {
    expect(formatPercent(8.25)).toBe("8.25%");
  });

  it("formatNumber applies options", () => {
    expect(formatNumber(1234.5, { maximumFractionDigits: 1 })).toBe("1,234.5");
  });

  it("formatDate handles invalid", () => {
    expect(formatDate("not-a-date")).toBe("");
  });

  it("formatDateShort and formatDateTime produce strings", () => {
    const d = new Date("2023-12-25T10:30:00Z");
    expect(formatDateShort(d)).toBeTruthy();
    expect(formatDateTime(d)).toBeTruthy();
  });

  it("formatDateWithTimeZone includes tz name", () => {
    const d = new Date("2023-12-25T10:30:00Z");
    expect(formatDateWithTimeZone(d, "UTC")).toContain("UTC");
  });
});

describe("format edge values", () => {
  it("handles null, undefined, NaN and blank input", () => {
    expect(formatAsset(null, "USDC")).toBe("0.00 USDC");
    expect(formatAsset(undefined, "USDC")).toBe("0.00 USDC");
    expect(formatXLM("")).toBe("0.00 XLM");
    expect(formatUsdc(null)).toBe("0.00 USDC");
    expect(formatUsdc("nope")).toBe("0.00 USDC");
    expect(formatPercent(NaN)).toBe("N/A");
    expect(formatPercent(null)).toBe("N/A");
    expect(formatNumber(undefined)).toBe("0");
    expect(formatCurrency("invalid", "USD")).toContain("0.00");
  });

  it("handles negative, zero and bigint values", () => {
    expect(formatXLM(-500)).toBe("-500.00 XLM");
    expect(formatXLM(0)).toBe("0.00 XLM");
    expect(formatXLM(BigInt(42))).toBe("42.00 XLM");
    expect(formatPercent(0)).toBe("0.00%");
  });

  it("handles unknown currency codes without throwing", () => {
    expect(formatCurrency(10, "ZZZ")).toContain("ZZZ");
  });

  it("keeps invalid dates empty and ignores invalid time zones", () => {
    expect(formatDate("not-a-date")).toBe("");
    expect(formatDateWithTimeZone("2023-12-25T10:30:00Z", "Not/AZone")).toBeTruthy();
  });
});

describe("locale and time zone support (#841)", () => {
  it("defaults to a deterministic locale and time zone", () => {
    expect(DEFAULT_LOCALE).toBe("en-US");
    expect(DEFAULT_TIME_ZONE).toBe("UTC");
    expect(formatXLM(1000, "de-DE")).toBe("1.000,00 XLM");
  });

  it("formats numbers and currency per locale", () => {
    expect(formatNumber(1234.5, { minimumFractionDigits: 2 }, "fr-FR")).toContain("1");
    expect(formatCurrency(1234.5, "EUR", "es-ES")).toContain("€");
    expect(formatPercent(12.5, "fr-FR")).toContain("12,50");
  });

  it("formats dates per locale and time zone", () => {
    const d = new Date("2023-12-25T23:30:00Z");
    expect(formatDateShort(d, "en-US", "UTC")).toBe("12/25/2023");
    expect(formatDateShort(d, "en-GB", "UTC")).toBe("25/12/2023");
    expect(formatDateShort(d, "en-US", "Asia/Tokyo")).toBe("12/26/2023");
    expect(formatDate(d, { year: "numeric" }, "es-ES", "UTC")).toBe("2023");
  });

  it("deadline formatting shows the time zone name", () => {
    const d = new Date("2023-12-25T10:30:00Z");
    expect(formatDeadline(d, "America/New_York", "en-US")).toContain("EST");
    expect(formatDeadline(d, "UTC", "en-US")).toContain("UTC");
  });
});


describe("lib/format", () => {
  describe("formatXLM", () => {
    it("adds thousand separators and two decimals", () => {
      expect(formatXLM(1234.5)).toBe("1,234.50 XLM");
      expect(formatXLM(0)).toBe("0.00 XLM");
    });

    it("rounds half away from zero at two decimals", () => {
      // 0.125 is exactly representable, so this asserts the rounding mode.
      expect(formatXLM(0.125)).toBe("0.13 XLM");
      expect(formatXLM(-0.125)).toBe("-0.13 XLM");
      expect(formatXLM(0.004)).toBe("0.00 XLM");
    });

    it("handles negative and large values", () => {
      expect(formatXLM(-1234.567)).toBe("-1,234.57 XLM");
      expect(formatXLM(1_000_000_000_000)).toBe("1,000,000,000,000.00 XLM");
    });

    it("accepts strings and bigint", () => {
      expect(formatXLM("2500.1")).toBe("2,500.10 XLM");
      expect(formatXLM(BigInt(10))).toBe("10.00 XLM");
    });

    it("falls back for invalid input", () => {
      expect(formatXLM("abc")).toBe("0.00 XLM");
      expect(formatXLM(Number.NaN)).toBe("0.00 XLM");
      expect(formatXLM(Number.POSITIVE_INFINITY)).toBe("0.00 XLM");
    });
  });

  describe("formatUsdc", () => {
    it("formats with separators and two decimals", () => {
      expect(formatUsdc(1250)).toBe("1,250.00 USDC");
      expect(formatUsdc("12.5")).toBe("12.50 USDC");
      expect(formatUsdc(0.125)).toBe("0.13 USDC");
    });

    it("treats missing and invalid input as zero", () => {
      expect(formatUsdc(null)).toBe("0.00 USDC");
      expect(formatUsdc(undefined)).toBe("0.00 USDC");
      expect(formatUsdc("nope")).toBe("0.00 USDC");
      expect(formatUsdc(Number.NEGATIVE_INFINITY)).toBe("0.00 USDC");
    });
  });

  describe("formatPercent", () => {
    it("formats to two decimals", () => {
      expect(formatPercent(8.25)).toBe("8.25%");
      expect(formatPercent(0)).toBe("0.00%");
      expect(formatPercent(-1.5)).toBe("-1.50%");
    });

    it("rounds explicitly at two decimals", () => {
      expect(formatPercent(8.125)).toBe("8.13%");
      expect(formatPercent(8.124)).toBe("8.12%");
    });

    it("returns N/A for missing or non-finite input", () => {
      expect(formatPercent(null)).toBe("N/A");
      expect(formatPercent(undefined)).toBe("N/A");
      expect(formatPercent(Number.NaN)).toBe("N/A");
      expect(formatPercent(Number.POSITIVE_INFINITY)).toBe("N/A");
    });
  });
});
