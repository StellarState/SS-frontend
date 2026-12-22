import { API_BASE } from "./shared";
import type { NettingAgreement, NettingDirection, NettingInvoice, NettingParty } from "@/lib/analytics/netting";
import type { RateAuctionData } from "@/lib/analytics/rateAuction";
import type { VaultReconciliationData } from "@/lib/analytics/vaultReconciliation";
import { parseInvestError } from "@/lib/investCurrency";
import { asRecord, booleanField, enumField, firstDefined, nullableStringField, numberField, optionalBooleanField, recordField, stringField } from "@/lib/unknown";
import type { Invoice } from "./types";

export async function fetchVaultReconciliation(
  jwt?: string,
): Promise<VaultReconciliationData> {
  const res = await fetch(`${API_BASE}/admin/vaults/reconciliation`, {
    headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
  });
  if (!res.ok) throw new Error("Failed to fetch vault reconciliation");
  return res.json();
}

export async function fetchNettingAgreements(jwt?: string): Promise<NettingAgreement[]> {
  const res = await fetch(`${API_BASE}/issuer/netting/agreements`, {
    headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
  });
  if (!res.ok) throw new Error("Failed to fetch netting agreements");
  return res.json();
}

/** Invoice candidates for a new netting proposal, including their investors. */
export async function fetchNettingInvoices(jwt?: string): Promise<NettingInvoice[]> {
  const res = await fetch(`${API_BASE}/issuer/netting/invoices`, {
    headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
  });
  if (!res.ok) throw new Error("Failed to fetch netting candidates");
  return res.json();
}

export interface ProposeNettingInput {
  debtor: string;
  creditor: string;
  invoices: Array<{
    id: string;
    direction: NettingDirection;
    amount: number;
  }>;
}

export async function proposeNettingAgreement(
  input: ProposeNettingInput,
  jwt?: string,
): Promise<NettingAgreement> {
  const res = await fetch(`${API_BASE}/issuer/netting/agreements`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw parseInvestError(await res.json().catch(() => null));
  return res.json();
}

export async function respondNettingConsent(
  agreementId: string,
  party: NettingParty,
  consent: boolean,
  jwt?: string,
): Promise<NettingAgreement> {
  const res = await fetch(
    `${API_BASE}/issuer/netting/agreements/${encodeURIComponent(agreementId)}/consent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify({ party, consent }),
    },
  );
  if (!res.ok) throw parseInvestError(await res.json().catch(() => null));
  return res.json();
}

export async function settleNettingAgreement(
  agreementId: string,
  jwt?: string,
): Promise<NettingAgreement> {
  const res = await fetch(
    `${API_BASE}/issuer/netting/agreements/${encodeURIComponent(agreementId)}/settle`,
    {
      method: "POST",
      headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
    },
  );
  if (!res.ok) throw parseInvestError(await res.json().catch(() => null));
  return res.json();
}

export async function cancelNettingAgreement(
  agreementId: string,
  jwt?: string,
): Promise<NettingAgreement> {
  const res = await fetch(
    `${API_BASE}/issuer/netting/agreements/${encodeURIComponent(agreementId)}/cancel`,
    {
      method: "POST",
      headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
    },
  );
  if (!res.ok) throw parseInvestError(await res.json().catch(() => null));
  return res.json();
}

export async function fetchRateAuction(
  invoiceId: string,
): Promise<RateAuctionData | null> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/rate-auction`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch rate auction");
  return res.json();
}

export interface CommitRateAuctionInput {
  invoiceId: string;
  amount: number;
  /** Rate displayed and locked at the moment of commitment. */
  lockedRate: number;
}

export async function commitRateAuction(
  input: CommitRateAuctionInput,
  jwt?: string,
): Promise<{ commitment_id: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(input.invoiceId)}/rate-auction/commit`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify({ amount: input.amount, locked_rate: input.lockedRate }),
    },
  );
  if (!res.ok) throw parseInvestError(await res.json().catch(() => null));
  return res.json();
}
/* ─── Debtor assignment consent flow (#590) ────────────────────────────────── */

export type InvoiceAssignmentParty = "issuer" | "old_debtor" | "new_debtor";

export type InvoiceAssignmentStatus = "none" | "pending" | "finalized" | "cancelled";

export interface InvoiceAssignmentConsents {
  issuer: boolean;
  old_debtor: boolean;
  new_debtor: boolean;
}

export interface InvoiceAssignment {
  invoice_id: string;
  status: InvoiceAssignmentStatus;
  issuer_address: string;
  current_debtor: string;
  old_debtor: string;
  proposed_new_debtor: string | null;
  consents: InvoiceAssignmentConsents;
  is_disputed?: boolean;
  is_settling?: boolean;
  blocked_reason?: string | null;
  updated_at?: string | null;
}

const INVOICE_ASSIGNMENT_STATUSES: InvoiceAssignmentStatus[] = [
  "none",
  "pending",
  "finalized",
  "cancelled",
];

function normalizeInvoiceAssignment(
  input: unknown,
  invoiceId: string,
): InvoiceAssignment {
  const raw = asRecord(input);
  const consentsRaw = recordField(raw, ["consents"]) ?? {};
  const consentFrom = (
    consentKeys: readonly string[],
    rawKeys: readonly string[],
  ): boolean =>
    optionalBooleanField(consentsRaw, consentKeys) ??
    booleanField(raw, rawKeys);
  const consents: InvoiceAssignmentConsents = {
    issuer: consentFrom(["issuer"], ["issuer_consented", "issuerConsented"]),
    old_debtor: consentFrom(
      ["old_debtor", "oldDebtor"],
      ["old_debtor_consented", "oldDebtorConsented"],
    ),
    new_debtor: consentFrom(
      ["new_debtor", "newDebtor"],
      ["new_debtor_consented", "newDebtorConsented"],
    ),
  };

  const allConsented = consents.issuer && consents.old_debtor && consents.new_debtor;
  const proposed = nullableStringField(raw, [
    "proposed_new_debtor",
    "proposedNewDebtor",
    "new_debtor",
  ]);
  const oldDebtor = stringField(raw, [
    "old_debtor",
    "oldDebtor",
    "current_debtor",
  ]);

  let status = enumField(
    raw,
    ["status"],
    INVOICE_ASSIGNMENT_STATUSES,
    "none",
  );
  if (status === "pending" && allConsented && proposed) {
    status = "finalized";
  }

  const currentDebtor =
    status === "finalized" && proposed
      ? proposed
      : stringField(raw, ["current_debtor", "currentDebtor"], oldDebtor);

  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    status,
    issuer_address: stringField(raw, [
      "issuer_address",
      "issuerAddress",
      "issuer",
    ]),
    current_debtor: currentDebtor,
    old_debtor: oldDebtor,
    proposed_new_debtor: proposed,
    consents,
    is_disputed: booleanField(raw, ["is_disputed", "isDisputed"]),
    is_settling: booleanField(raw, ["is_settling", "isSettling"]),
    blocked_reason: nullableStringField(raw, [
      "blocked_reason",
      "blockedReason",
    ]),
    updated_at: nullableStringField(raw, ["updated_at", "updatedAt"]),
  };
}

export async function fetchInvoiceAssignment(
  invoiceId: string,
): Promise<InvoiceAssignment | null> {
  const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/assignment`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch invoice assignment");
  const raw = await res.json();
  return normalizeInvoiceAssignment(raw, invoiceId);
}

export async function proposeInvoiceAssignment(
  invoiceId: string,
  body: { proposed_new_debtor: string; wallet: string },
): Promise<InvoiceAssignment> {
  const res = await fetch(`${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/assignment`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "propose_assignment", ...body }),
  });
  if (!res.ok) throw new Error("Failed to propose debtor assignment");
  const raw = await res.json();
  return normalizeInvoiceAssignment(raw, invoiceId);
}

export async function consentInvoiceAssignment(
  invoiceId: string,
  body: { party: InvoiceAssignmentParty; wallet: string },
): Promise<InvoiceAssignment> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/assignment/consent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "consent_assignment", ...body }),
    },
  );
  if (!res.ok) throw new Error("Failed to record assignment consent");
  const raw = await res.json();
  return normalizeInvoiceAssignment(raw, invoiceId);
}

export async function cancelInvoiceAssignment(
  invoiceId: string,
  body: { wallet: string },
): Promise<InvoiceAssignment> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/assignment/cancel`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "cancel_assignment", ...body }),
    },
  );
  if (!res.ok) throw new Error("Failed to cancel debtor assignment");
  const raw = await res.json();
  return normalizeInvoiceAssignment(raw, invoiceId);
}

/* ─── Restructuring proposal voting (#589) ─────────────────────────────────── */

export type RestructureVoteDecision = "accept" | "reject";

export type RestructureProposalStatus = "active" | "executed" | "failed";

export interface RestructureProposal {
  id: string;
  invoice_id: string;
  /** Haircut percentage reduction (0-100), e.g. 20 means 20% haircut and 80% recovery. */
  haircut_percentage: number;
  /** Proposed new due date (ISO timestamp). */
  new_due_date: string;
  /** Total principal eligible to vote, in XLM. */
  total_principal: number;
  /** Principal weight that voted to accept, in XLM. */
  accepted_principal: number;
  /** Principal weight that voted to reject, in XLM. */
  rejected_principal: number;
  /** Configured supermajority threshold in percent (e.g. 66.67 or 75). */
  supermajority_threshold_pct: number;
  /** Voting period end timestamp (ISO string). */
  ends_at: string;
  status: RestructureProposalStatus;
  /** Optional map of wallet address -> vote decision. */
  voted_wallets?: Record<string, RestructureVoteDecision>;
  /** Optional connected investor's recorded vote decision. */
  user_vote?: RestructureVoteDecision | null;
  reason?: string | null;
}

/**
 * Computes an investor's recovery amount after applying the proposal's haircut
 * percentage (#589).
 */
export function calculateRestructureRecovery(
  investorClaim: number,
  haircutPercentage: number,
): number {
  if (!(investorClaim > 0)) return 0;
  const clampedHaircut = Math.min(100, Math.max(0, haircutPercentage));
  const recovery = investorClaim * (1 - clampedHaircut / 100);
  return Math.round(recovery * 100) / 100;
}

function normalizeRestructureProposal(
  input: unknown,
  invoiceId: string,
): RestructureProposal {
  const raw = asRecord(input);
  const rawStatus = stringField(raw, ["status"], "active").toLowerCase();
  const status: RestructureProposalStatus =
    rawStatus === "executed"
      ? "executed"
      : rawStatus === "failed" || rawStatus === "rejected"
        ? "failed"
        : "active";

  const votedWalletsRaw = recordField(raw, ["voted_wallets"]);
  const voted_wallets = votedWalletsRaw
    ? Object.fromEntries(
        Object.entries(votedWalletsRaw).filter(
          (entry): entry is [string, RestructureVoteDecision] =>
            entry[1] === "accept" || entry[1] === "reject",
        ),
      )
    : undefined;
  const userVote = firstDefined(raw, ["user_vote", "userVote"]);
  return {
    id: stringField(raw, ["id", "proposal_id"], `restructure-${invoiceId}`),
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    haircut_percentage: numberField(raw, [
      "haircut_percentage",
      "haircutPercentage",
      "haircut",
    ]),
    new_due_date: stringField(raw, [
      "new_due_date",
      "newDueDate",
      "proposed_due_date",
    ]),
    total_principal: numberField(raw, [
      "total_principal",
      "totalPrincipal",
      "total_weight",
    ]),
    accepted_principal: numberField(raw, [
      "accepted_principal",
      "acceptedPrincipal",
      "votes_for",
    ]),
    rejected_principal: numberField(raw, [
      "rejected_principal",
      "rejectedPrincipal",
      "votes_against",
    ]),
    supermajority_threshold_pct: numberField(
      raw,
      [
        "supermajority_threshold_pct",
        "supermajorityThresholdPct",
        "supermajority_threshold",
        "threshold_pct",
      ],
      66.67,
    ),
    ends_at: stringField(raw, ["ends_at", "endsAt"]),
    status,
    voted_wallets,
    user_vote:
      userVote === "accept" || userVote === "reject" ? userVote : null,
    reason: nullableStringField(raw, ["reason"]),
  };
}

export async function fetchRestructureProposal(
  invoiceId: string,
  wallet?: string | null,
): Promise<RestructureProposal | null> {
  const query = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/restructure-proposal${query}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch restructuring proposal");
  const raw = await res.json();
  return normalizeRestructureProposal(raw, invoiceId);
}

export async function voteOnRestructureProposal(
  invoiceId: string,
  body: {
    wallet: string;
    decision: RestructureVoteDecision;
    principal?: number;
  },
): Promise<RestructureProposal> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/restructure-proposal/votes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "vote_restructure", ...body }),
    },
  );
  if (!res.ok) throw new Error("Failed to submit restructuring vote");
  const raw = await res.json();
  return normalizeRestructureProposal(raw, invoiceId);
}

/* ─── Issuer tier, limits & progress (#604) ────────────────────────────────── */

export type {
  IssuerTierConfig,
  IssuerTierDemotion,
  IssuerTierHistoryCounts,
  IssuerTierLimits,
  IssuerTierName,
  IssuerTierNextRequirements,
  IssuerTierStatus,
} from "@/lib/issuers";
