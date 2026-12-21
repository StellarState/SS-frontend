import { describe, expect, it } from "vitest";
import { disputeOverSla, hasReviewRationale, maskScreeningReference, screeningIsOverdue } from "@/lib/adminReviewRules";
import { availableUnderwriterCapacity, underwriterReputation } from "@/lib/underwriterProfile";
import { offerExpired, offerImpact, validateOfferTerms } from "@/lib/secondaryOffers";

describe("review, offer, and underwriter rules", () => {
  it("calculates underwriter reputation from resolved outcomes and remaining capacity", () => {
    expect(underwriterReputation({ settled_invoices: 8, defaulted_invoices: 2, total_capacity: 1000, active_cover: 350 })).toBe(80);
    expect(underwriterReputation({ settled_invoices: 0, defaulted_invoices: 0, total_capacity: 1, active_cover: 0 })).toBeNull();
    expect(availableUnderwriterCapacity({ settled_invoices: 1, defaulted_invoices: 0, total_capacity: 1000, active_cover: 350 })).toBe(650);
  });

  it("validates binding offer terms, fair-value impact and expiry", () => {
    const terms = { price_per_fraction: 12, quantity: 3, expires_at: "2026-12-20T00:00:00.000Z" };
    expect(validateOfferTerms(terms, Date.parse("2026-12-18T00:00:00.000Z"))).toEqual([]);
    expect(validateOfferTerms({ ...terms, quantity: 1.5, expires_at: "invalid" })).toHaveLength(2);
    expect(offerImpact(12, 3, 10)).toMatchObject({ fair_value_total: 30, offer_total: 36, difference: 6, difference_percentage: 20 });
    expect(offerExpired(terms.expires_at, Date.parse("2026-12-21T00:00:00.000Z"))).toBe(true);
  });

  it("masks screening references and warns only after the 48-hour threshold", () => {
    const checkedAt = "2026-12-16T00:00:00.000Z";
    const now = Date.parse("2026-12-18T00:00:01.000Z");
    expect(maskScreeningReference("ACC-12345678")).toBe("••••••••5678");
    expect(screeningIsOverdue(checkedAt, now)).toBe(true);
    expect(screeningIsOverdue(checkedAt, Date.parse("2026-12-17T23:59:59.000Z"))).toBe(false);
  });

  it("requires a rationale and identifies disputes beyond the SLA", () => {
    expect(hasReviewRationale(" valid note ")).toBe(true);
    expect(hasReviewRationale("no")).toBe(false);
    expect(disputeOverSla("2026-12-15T00:00:00.000Z", 48, Date.parse("2026-12-18T00:00:00.000Z"))).toBe(true);
  });
});