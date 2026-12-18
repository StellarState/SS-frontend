import { API_BASE, ApiError, authHeaders } from "@/lib/api/shared";

async function request<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...authHeaders(token), ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = await response.json();
      if (typeof payload?.message === "string") message = payload.message;
      else if (typeof payload?.error === "string") message = payload.error;
    } catch {
      // Preserve the status-based fallback when the response has no JSON body.
    }
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export type InsurancePolicyStatus = "active" | "pending" | "expired" | "not_covered";
export type InsuranceClaimStatus = "submitted" | "reviewing" | "approved" | "rejected" | "paid" | "closed";

export interface InsuranceClaimRecord {
  id: string;
  incident_date: string;
  submitted_at: string;
  status: InsuranceClaimStatus;
  decision_at?: string | null;
  resolution_note?: string | null;
  payout_amount?: number | null;
}

export interface InvoiceInsuranceCoverage {
  invoice_id: string;
  provider: string;
  policy_number: string;
  premium: number;
  premium_currency: string;
  coverage_limit: number;
  deductible: number;
  status: InsurancePolicyStatus;
  claims: InsuranceClaimRecord[];
  protection_after_resolution?: {
    coverage_limit: number;
    deductible: number;
    status: InsurancePolicyStatus;
    updated_at: string;
  } | null;
}

export async function fetchInvoiceInsurance(invoiceId: string, token?: string): Promise<InvoiceInsuranceCoverage | null> {
  const response = await fetch(`${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/insurance`, { headers: authHeaders(token) });
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError(response.status, "Could not load invoice insurance coverage");
  return response.json();
}

export function submitInsuranceClaim(
  invoiceId: string,
  input: { incident_date: string; description: string; signed_evidence: File; signed_evidence_confirmed: true },
  token?: string,
): Promise<InvoiceInsuranceCoverage> {
  const body = new FormData();
  body.set("incident_date", input.incident_date);
  body.set("description", input.description);
  body.set("signed_evidence", input.signed_evidence);
  body.set("signed_evidence_confirmed", "true");
  return request(`/invoices/${encodeURIComponent(invoiceId)}/insurance/claims`, token, {
    method: "POST",
    body,
  });
}

export interface PartialSettlementPosition {
  investor_address: string;
  principal_owed: number;
}

export interface PartialSettlementInvoice {
  invoice_id: string;
  title: string;
  payment_received: number;
  currency: string;
  principal_due: number;
  fees_due: number;
  reserve_target: number;
  positions: PartialSettlementPosition[];
}

export interface PartialSettlementInput {
  invoice_id: string;
  amount_received: number;
  principal: number;
  fees: number;
  reserve: number;
}

export interface PartialSettlementDistribution {
  investor_address: string;
  principal: number;
  fees: number;
  reserve: number;
  total: number;
}

export interface PartialSettlementPreview {
  amount_received: number;
  principal: number;
  fees: number;
  reserve: number;
  distributions: PartialSettlementDistribution[];
}

export interface PartialSettlementProposal {
  id: string;
  invoice_id: string;
  invoice_title: string;
  amount_received: number;
  principal: number;
  fees: number;
  reserve: number;
  status: "pending_approval" | "approved" | "settled" | "rejected";
  proposed_by: string;
  approved_by?: string | null;
  created_at: string;
  preview: PartialSettlementPreview;
  receipt?: { tx_hash: string; settled_at: string; amount_distributed: number } | null;
}

export interface PartialSettlementsResponse {
  invoices: PartialSettlementInvoice[];
  proposals: PartialSettlementProposal[];
}

export async function fetchPartialSettlements(token: string): Promise<PartialSettlementsResponse> {
  return request("/issuer/partial-settlements", token);
}

export function previewPartialSettlement(input: PartialSettlementInput, token: string): Promise<PartialSettlementPreview> {
  return request("/issuer/partial-settlements/preview", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function proposePartialSettlement(input: PartialSettlementInput, token: string): Promise<PartialSettlementProposal> {
  return request("/issuer/partial-settlements/proposals", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function approvePartialSettlement(proposalId: string, token: string): Promise<PartialSettlementProposal> {
  return request(`/issuer/partial-settlements/proposals/${encodeURIComponent(proposalId)}/approve`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
}

export interface CovenantProposal {
  id: string;
  action: "waiver" | "extension" | "restructuring";
  proposed_terms: string;
  status: "open" | "approved" | "rejected" | "expired";
  proposer: string;
  created_at: string;
  expires_at: string;
  eligible_principal: number;
  approval_principal: number;
  rejection_principal: number;
  quorum_percentage: number;
  outcome?: string | null;
}

export interface CovenantTimelineEntry {
  id: string;
  event: string;
  actor: string;
  created_at: string;
  details?: string | null;
}

export interface CovenantBreach {
  id: string;
  covenant_name: string;
  measured_value: number;
  threshold: number;
  unit: string;
  breached_at: string;
  evidence: Array<{ id: string; name: string; url: string; submitted_at: string }>;
  proposals: CovenantProposal[];
  timeline: CovenantTimelineEntry[];
}

export async function fetchCovenantBreaches(token: string): Promise<CovenantBreach[]> {
  return request("/issuer/covenant-breaches", token);
}

export function createCovenantProposal(
  breachId: string,
  input: { action: CovenantProposal["action"]; proposed_terms: string; evidence: File },
  token: string,
): Promise<CovenantProposal> {
  const body = new FormData();
  body.set("action", input.action);
  body.set("proposed_terms", input.proposed_terms);
  body.set("evidence", input.evidence);
  return request(`/issuer/covenant-breaches/${encodeURIComponent(breachId)}/proposals`, token, {
    method: "POST",
    body,
  });
}

export function voteOnCovenantProposal(
  proposalId: string,
  vote: "approve" | "reject",
  token: string,
): Promise<CovenantProposal> {
  return request(`/issuer/covenant-proposals/${encodeURIComponent(proposalId)}/votes`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vote }),
  });
}
