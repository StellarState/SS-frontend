import { describe, expect, it } from "vitest";
import { isValidEffectiveDate, validateDiscountRates, validateRiskWeights } from "@/lib/adminPricingRules";

describe("admin pricing validators", () => {
  it("requires non-negative risk weights to sum to the configured total", () => {
    expect(validateRiskWeights([
      { key: "payment_history", weight: 40 },
      { key: "issuer_age", weight: 60 },
    ], 100)).toEqual([]);
    expect(validateRiskWeights([
      { key: "payment_history", weight: -1 },
      { key: "issuer_age", weight: 60 },
    ], 100)).toEqual([
      "Each risk weight must be a non-negative number.",
      "Risk weights must sum to 100.",
    ]);
  });

  it("validates discount rate range and monotonic risk tier ordering", () => {
    const rates = [
      { risk_tier: "A", tenor_days: 30, rate_percentage: 2 },
      { risk_tier: "B", tenor_days: 30, rate_percentage: 3 },
      { risk_tier: "C", tenor_days: 30, rate_percentage: 4 },
      { risk_tier: "D", tenor_days: 30, rate_percentage: 5 },
    ];
    expect(validateDiscountRates(rates)).toEqual([]);
    expect(validateDiscountRates(rates.slice(0, 3))).toContain("A rate is required for risk tier D and 30 days.");
    expect(validateDiscountRates([
      ...rates.slice(0, 2),
      { ...rates[2], rate_percentage: 2.5 },
      rates[3],
    ])).toContain("Discount rates must not decrease as risk tier increases for 30 days.");
    expect(validateDiscountRates([{ ...rates[0], rate_percentage: 101 }])).toContain(
      "Rates must be between 0 and 100, with a positive tenor.",
    );
  });

  it("accepts only valid effective dates today or later", () => {
    const now = Date.parse("2026-12-18T12:00:00.000Z");
    expect(isValidEffectiveDate("2026-12-18", now)).toBe(true);
    expect(isValidEffectiveDate("2026-12-17", now)).toBe(false);
    expect(isValidEffectiveDate("2026-02-31", now)).toBe(false);
  });
});