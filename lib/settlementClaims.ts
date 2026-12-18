export interface SettlementClaimCandidate {
  invoice_id: string;
  settled_at: string;
  return_amount: number;
  fees_deducted?: number;
  net_return?: number;
  claim_eligible?: boolean;
  ineligibility_reason?: string | null;
}

export interface ClaimEligibility {
  eligible: boolean;
  reason: string | null;
}

export interface DelegatedClaimInput {
  invoice_id: string;
  investor_address: string;
}

export function buildDelegatedClaimInput(
  invoiceId: string,
  investorAddress: string | null | undefined,
): DelegatedClaimInput | null {
  const invoice = invoiceId.trim();
  const investor = investorAddress?.trim();
  return invoice && investor ? { invoice_id: invoice, investor_address: investor } : null;
}

/** Local display guard only; the settlement service remains authoritative. */
export function getClaimEligibility(
  settlement: SettlementClaimCandidate,
  now: number = Date.now(),
): ClaimEligibility {
  if (settlement.claim_eligible === false) {
    return {
      eligible: false,
      reason: settlement.ineligibility_reason || "The settlement service marked this claim ineligible.",
    };
  }

  if (!settlement.invoice_id.trim()) {
    return { eligible: false, reason: "Missing invoice identifier." };
  }

  const settledAt = Date.parse(settlement.settled_at);
  if (!Number.isFinite(settledAt) || settledAt > now) {
    return { eligible: false, reason: "Settlement date is not valid yet." };
  }

  if (!Number.isFinite(settlement.return_amount) || settlement.return_amount <= 0) {
    return { eligible: false, reason: "No positive payout is available." };
  }

  return { eligible: true, reason: null };
}

export function estimateClaimFee(settlement: SettlementClaimCandidate): number | null {
  return Number.isFinite(settlement.fees_deducted)
    ? Math.max(0, settlement.fees_deducted ?? 0)
    : null;
}

export function estimateClaimPayout(settlement: SettlementClaimCandidate): number {
  if (Number.isFinite(settlement.net_return)) {
    return Math.max(0, settlement.net_return ?? 0);
  }

  return Math.max(
    0,
    settlement.return_amount - (estimateClaimFee(settlement) ?? 0),
  );
}