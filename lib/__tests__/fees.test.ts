import { describe, expect, it } from "vitest";
import {
  SAMPLE_INVESTMENT,
  calculateFee,
  computeWorkedFeeExamples,
  formatFeeCurrency,
} from "../fees";

describe("lib/fees", () => {
  it("calculates percentage fees and formats currency", () => {
    expect(calculateFee(10_000, 1.5)).toBe(150);
    expect(formatFeeCurrency(150)).toContain("150.00");
  });

  it("computes worked examples across all fee types", () => {
    const result = computeWorkedFeeExamples([
      { fee_type: "investment_fee", rate_percentage: 2, description: "", updated_at: "" },
      { fee_type: "secondary_market_fee", rate_percentage: 1, description: "", updated_at: "" },
      { fee_type: "settlement_fee", rate_percentage: 3, description: "", updated_at: "" },
      { fee_type: "early_exit_penalty", rate_percentage: 5, description: "", updated_at: "" },
    ]);

    expect(result.investmentFeeAmount).toBe((SAMPLE_INVESTMENT * 2) / 100);
    expect(result.netAfterInvestment).toBe(9800);
    expect(result.secondaryFeeAmount).toBe(98);
    expect(result.netAfterSecondary).toBe(9702);
    expect(result.settlementFeeAmount).toBe(300);
    expect(result.earlyExitAmount).toBe(500);
  });

  it("defaults missing fee tiers to zero", () => {
    const result = computeWorkedFeeExamples([]);
    expect(result.investmentFeeAmount).toBe(0);
    expect(result.netAfterInvestment).toBe(SAMPLE_INVESTMENT);
    expect(result.secondaryFeeAmount).toBe(0);
  });
});
