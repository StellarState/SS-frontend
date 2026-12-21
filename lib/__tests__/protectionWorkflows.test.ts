import { describe, expect, it } from "vitest";
import { canWithdrawCollateral, collateralBandFromThresholds, previewCollateralTopUp } from "@/lib/collateralHealth";
import { previewPartialSettlementDistributions, validatePartialSettlementAllocation } from "@/lib/partialSettlement";
import { covenantVoteProgress } from "@/lib/covenantVoting";
import { canSubmitInsuranceClaim, insuranceClaimIsResolved } from "@/lib/insuranceClaims";

describe("protection workflow calculations", () => {
  it("classifies collateral bands and blocks withdrawals below minimum", () => {
    const health = { required: 100, posted: 125, warning_ratio: 1.2, liquidation_ratio: 1, minimum_withdrawal_ratio: 1.1 };
    expect(collateralBandFromThresholds(1.25, health)).toBe("safe");
    expect(collateralBandFromThresholds(1.15, health)).toBe("warning");
    expect(collateralBandFromThresholds(0.95, health)).toBe("critical");
    expect(previewCollateralTopUp(health, 25)).toBe(1.5);
    expect(canWithdrawCollateral(health, 20)).toBe(true);
    expect(canWithdrawCollateral(health, 30)).toBe(false);
    expect(canWithdrawCollateral({ ...health, minimum_withdrawal_ratio: null }, 1)).toBe(false);
  });

  it("requires exact partial-payment allocation and distributes pro rata", () => {
    const allocation = { amount_received: 150, principal: 100, fees: 30, reserve: 20 };
    expect(validatePartialSettlementAllocation(allocation)).toEqual([]);
    expect(validatePartialSettlementAllocation({ ...allocation, reserve: 10 })).not.toEqual([]);
    const rows = previewPartialSettlementDistributions([
      { investor_address: "GONE", principal_owed: 100 },
      { investor_address: "GTWO", principal_owed: 200 },
    ], allocation);
    expect(rows.map((row) => row.total)).toEqual([50, 100]);
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(allocation.amount_received);
  });

  it("uses principal-weighted participation and disables expired proposals", () => {
    const proposal = { eligible_principal: 1000, approval_principal: 450, rejection_principal: 100, quorum_percentage: 50, expires_at: "2026-12-20T00:00:00.000Z", status: "open" as const };
    expect(covenantVoteProgress(proposal, Date.parse("2026-12-18T00:00:00.000Z"))).toMatchObject({ quorum_met: true, can_vote: true, participation_percentage: 55 });
    expect(covenantVoteProgress(proposal, Date.parse("2026-12-21T00:00:00.000Z")).can_vote).toBe(false);
  });

  it("requires active cover and no open claim, and recognizes resolved states", () => {
    expect(canSubmitInsuranceClaim("active", [])).toBe(true);
    expect(canSubmitInsuranceClaim("expired", [])).toBe(false);
    expect(canSubmitInsuranceClaim("active", [{ status: "reviewing" }])).toBe(false);
    expect(insuranceClaimIsResolved("paid")).toBe(true);
    expect(insuranceClaimIsResolved("submitted")).toBe(false);
  });
});