import { describe, it, expect } from "vitest";
import {
  DAYS_PER_YEAR,
  DEFAULT_PLATFORM_FEE_PERCENT,
  YIELD_PRESET_AMOUNTS,
  calculateAnnualisedYield,
  calculateGrossReturn,
  calculatePlatformFee,
  calculateYield,
} from "../yieldCalculator";

describe("lib/yieldCalculator", () => {
  it("uses a 1.5% fee and a 365-day year", () => {
    expect(DEFAULT_PLATFORM_FEE_PERCENT).toBe(1.5);
    expect(DAYS_PER_YEAR).toBe(365);
    expect(YIELD_PRESET_AMOUNTS).toEqual([1000, 5000, 10000, 50000]);
  });

  describe("calculateGrossReturn", () => {
    it("accrues simple interest pro rata", () => {
      expect(calculateGrossReturn(10_000, 12, 365)).toBeCloseTo(1200, 10);
      expect(calculateGrossReturn(10_000, 12, 90)).toBeCloseTo(295.890410958904, 9);
    });

    it("does not round intermediate values", () => {
      // 100 × 10% × 1/365 — kept at full precision, rounding is a display concern.
      expect(calculateGrossReturn(100, 10, 1)).toBeCloseTo(0.0273972602739726, 15);
    });

    it("returns 0 for zero, negative or non-finite input", () => {
      expect(calculateGrossReturn(0, 12, 90)).toBe(0);
      expect(calculateGrossReturn(1000, -5, 90)).toBe(0);
      expect(calculateGrossReturn(1000, 12, 0)).toBe(0);
      expect(calculateGrossReturn(Number.NaN, 12, 90)).toBe(0);
      expect(calculateGrossReturn(1000, Number.POSITIVE_INFINITY, 90)).toBe(0);
    });

    it("handles large principals", () => {
      expect(calculateGrossReturn(1e15, 10, 365)).toBeCloseTo(1e14, 0);
    });
  });

  describe("calculatePlatformFee", () => {
    it("defaults to 1.5% of gross", () => {
      expect(calculatePlatformFee(1200)).toBeCloseTo(18, 10);
    });

    it("ignores negative or invalid gross and fee rates", () => {
      expect(calculatePlatformFee(-100)).toBe(0);
      expect(calculatePlatformFee(100, -1)).toBe(0);
      expect(calculatePlatformFee(Number.NaN)).toBe(0);
      expect(calculatePlatformFee(100, 0)).toBe(0);
    });
  });

  describe("calculateAnnualisedYield", () => {
    it("rescales net return to a yearly percentage", () => {
      expect(calculateAnnualisedYield(1182, 10_000, 365)).toBeCloseTo(11.82, 10);
      expect(calculateAnnualisedYield(100, 1000, 73)).toBeCloseTo(50, 10);
    });

    it("returns 0 when principal or tenor is missing", () => {
      expect(calculateAnnualisedYield(100, 0, 90)).toBe(0);
      expect(calculateAnnualisedYield(100, 1000, 0)).toBe(0);
      expect(calculateAnnualisedYield(Number.NaN, 1000, 90)).toBe(0);
    });
  });

  describe("calculateYield", () => {
    it("combines gross, fee, net, payout and annualised yield", () => {
      const r = calculateYield({ amount: 10_000, yieldRate: 12, tenorDays: 365 });
      expect(r.grossReturn).toBeCloseTo(1200, 10);
      expect(r.platformFee).toBeCloseTo(18, 10);
      expect(r.netReturn).toBeCloseTo(1182, 10);
      expect(r.totalPayout).toBeCloseTo(11_182, 10);
      expect(r.annualisedYield).toBeCloseTo(11.82, 10);
    });

    it("annualises a short tenor back to the net rate", () => {
      const r = calculateYield({ amount: 10_000, yieldRate: 12, tenorDays: 90 });
      expect(r.annualisedYield).toBeCloseTo(11.82, 10);
    });

    it("never returns a negative net when the fee exceeds 100%", () => {
      const r = calculateYield({ amount: 1000, yieldRate: 10, tenorDays: 365, feeRate: 150 });
      expect(r.netReturn).toBe(0);
      expect(r.totalPayout).toBe(1000);
    });

    it("returns zeros for invalid input", () => {
      const r = calculateYield({ amount: -1, yieldRate: 12, tenorDays: 90 });
      expect(r).toEqual({
        grossReturn: 0,
        platformFee: 0,
        netReturn: 0,
        totalPayout: 0,
        annualisedYield: 0,
      });
    });
  });
});
