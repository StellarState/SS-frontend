import { describe, it, expect } from "vitest";
import {
  PRICE_IMPACT_HIGH_THRESHOLD,
  PRICE_IMPACT_WARNING_THRESHOLD,
  calculatePriceImpact,
  getPriceImpactLevel,
} from "../priceImpact";

describe("lib/priceImpact", () => {
  describe("calculatePriceImpact", () => {
    it("is the share of the funding cap in percent", () => {
      expect(calculatePriceImpact(500, 10_000)).toBe(5);
      expect(calculatePriceImpact(10_000, 10_000)).toBe(100);
    });

    it("rounds to two decimals", () => {
      expect(calculatePriceImpact(1, 3)).toBe(33.33);
      expect(calculatePriceImpact(2, 3)).toBe(66.67);
    });

    it("handles large values and amounts above the cap", () => {
      expect(calculatePriceImpact(1e15, 1e15)).toBe(100);
      expect(calculatePriceImpact(2e12, 1e12)).toBe(200);
    });

    it("returns 0 for zero, negative or non-finite input", () => {
      expect(calculatePriceImpact(0, 100)).toBe(0);
      expect(calculatePriceImpact(-10, 100)).toBe(0);
      expect(calculatePriceImpact(10, 0)).toBe(0);
      expect(calculatePriceImpact(10, -100)).toBe(0);
      expect(calculatePriceImpact(Number.NaN, 100)).toBe(0);
      expect(calculatePriceImpact(10, Number.POSITIVE_INFINITY)).toBe(0);
    });
  });

  describe("getPriceImpactLevel", () => {
    it("uses 5% and 10% thresholds", () => {
      expect(PRICE_IMPACT_WARNING_THRESHOLD).toBe(5);
      expect(PRICE_IMPACT_HIGH_THRESHOLD).toBe(10);
    });

    it("is exclusive at each threshold", () => {
      expect(getPriceImpactLevel(0)).toBe("none");
      expect(getPriceImpactLevel(5)).toBe("none");
      expect(getPriceImpactLevel(5.01)).toBe("warning");
      expect(getPriceImpactLevel(10)).toBe("warning");
      expect(getPriceImpactLevel(10.01)).toBe("high");
    });
  });
});
