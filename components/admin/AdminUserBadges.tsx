"use client";

import { Badge } from "@/components/ui/badge";
import type { AdminUserRowExtended, AdminUserRole } from "@/lib/api/adminUsers";
import type { KycStatus } from "@/lib/api/kyc";

export const ROLES: AdminUserRole[] = ["user", "seller", "admin"];

export const KYC_STATUS_LABELS: Record<KycStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  flagged: "Flagged",
  not_submitted: "Not Submitted",
};

export const ACCREDITATION_LABELS: Record<
  AdminUserRowExtended["accreditation_tier"],
  string
> = {
  unaccredited: "Unaccredited",
  accredited: "Accredited",
  qualified: "Qualified",
};

export function shortenWallet(wallet: string): string {
  if (wallet.length <= 12) return wallet;
  return `${wallet.slice(0, 4)}...${wallet.slice(-4)}`;
}

export function KycStatusBadge({ status }: { status: KycStatus }) {
  const variant =
    status === "approved"
      ? "default"
      : status === "rejected"
        ? "destructive"
        : status === "flagged"
          ? "destructive"
          : status === "pending"
            ? "secondary"
            : "outline";

  return (
    <Badge variant={variant} data-testid={`user-kyc-status-${status}`}>
      {KYC_STATUS_LABELS[status]}
    </Badge>
  );
}
