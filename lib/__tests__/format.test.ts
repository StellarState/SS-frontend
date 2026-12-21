import { describe, it, expect } from "vitest";
import { formatPercent, formatUsdc, formatXLM } from "../format";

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
      expect(formatXLM(10n)).toBe("10.00 XLM");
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
