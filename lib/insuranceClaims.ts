import type { InsuranceClaimStatus, InsurancePolicyStatus } from "@/lib/api/protectionFlows";

const OPEN_CLAIM_STATUSES: InsuranceClaimStatus[] = ["submitted", "reviewing"];

export function canSubmitInsuranceClaim(
  policyStatus: InsurancePolicyStatus,
  existingClaims: readonly { status: InsuranceClaimStatus }[],
): boolean {
  return policyStatus === "active" && !existingClaims.some((claim) => OPEN_CLAIM_STATUSES.includes(claim.status));
}

export function insuranceClaimIsResolved(status: InsuranceClaimStatus): boolean {
  return status === "approved" || status === "rejected" || status === "paid" || status === "closed";
}