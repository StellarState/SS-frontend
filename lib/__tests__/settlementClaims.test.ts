import { describe, expect, it } from "vitest";
import {
  buildDelegatedClaimInput,
  estimateClaimFee,
  estimateClaimPayout,
  getClaimEligibility,
  type SettlementClaimCandidate,
} from "@/lib/settlementClaims";

const candidate: SettlementClaimCandidate = {
  invoice_id: "inv-1",
  settled_at: "2026-12-17T00:00:00.000Z",
  return_amount: 110,
  fees_deducted: 4,
};

describe("settlement claim eligibility and estimates", () => {
  it("allows a valid, positive, settled claim", () => {
    expect(getClaimEligibility(candidate, Date.parse("2026-12-18T00:00:00.000Z"))).toEqual({
      eligible: true,
      reason: null,
    });
  });

  it("honors a server eligibility rejection for individual and bulk UI", () => {
    expect(getClaimEligibility({
      ...candidate,
      claim_eligible: false,
      ineligibility_reason: "Operator approval expired",
    })).toEqual({ eligible: false, reason: "Operator approval expired" });
  });

  it("requires both invoice and investor identity for delegated claim requests", () => {
    expect(buildDelegatedClaimInput(" inv-1 ", " GINVESTOR ")).toEqual({
      invoice_id: "inv-1",
      investor_address: "GINVESTOR",
    });
    expect(buildDelegatedClaimInput("inv-1", null)).toBeNull();
  });

  it("rejects invalid settlement dates and non-positive payouts", () => {
    expect(getClaimEligibility({ ...candidate, settled_at: "invalid" }).eligible).toBe(false);
    expect(getClaimEligibility({ ...candidate, return_amount: 0 }).eligible).toBe(false);
  });

  it("calculates fee and net payout estimates without inventing unknown fees", () => {
    expect(estimateClaimFee(candidate)).toBe(4);
    expect(estimateClaimPayout(candidate)).toBe(106);
    expect(estimateClaimFee({ ...candidate, fees_deducted: undefined })).toBeNull();
    expect(estimateClaimPayout({ ...candidate, fees_deducted: undefined })).toBe(110);
    expect(estimateClaimPayout({ ...candidate, net_return: 102 })).toBe(102);
  });
});
