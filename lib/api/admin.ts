import { API_BASE, authHeaders } from "./shared";
import { readErrorMessage } from "./errors";
import type { DefaultResolutionHolder } from "./invoices";

export interface AdminInvoiceRow {
  invoiceId: string;
  sellerName: string;
  faceValue: number;
  submittedAt: string;
  documentUrl?: string;
  status: string;
}

export interface AdminInvoicesResponse {
  invoices: AdminInvoiceRow[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchAdminInvoices(
  status = "pending",
  cursor?: string,
  token?: string,
): Promise<AdminInvoicesResponse> {
  const params = new URLSearchParams({ status });
  if (cursor) params.set("cursor", cursor);
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}/admin/invoices?${params}`, { headers });
  if (!res.ok) throw new Error("Failed to fetch admin invoices");
  return res.json();
}

export async function approveAdminInvoice(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}/admin/invoices/${invoiceId}/approve`, {
    method: "POST",
    headers,
  });
  if (!res.ok) throw new Error("Failed to approve invoice");
  return res.json();
}

// ??? Settlement multi-sig (issue #118) ??????????????????????????????????????
//
// Two admins must act to settle a funded invoice: one proposes a repayment
// amount, a second (different) admin approves and executes it.

export interface SettlementProposal {
  id: string;
  amount: number;
  proposed_by: string;
  proposed_at: string;
}

export interface SettlementInvoiceRow {
  invoice_id: string;
  title: string;
  face_value: number;
  seller: string;
  proposal: SettlementProposal | null;
}

export interface SettlementsResponse {
  invoices: SettlementInvoiceRow[];
  has_more: boolean;
  next_cursor: string | null;
}

/** Lists funded invoices awaiting settlement, each annotated with its open
 * proposal (if any) so the UI doesn't need one request per invoice. */
export async function fetchSettlements(
  cursor?: string,
  token?: string,
): Promise<SettlementsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(`${API_BASE}/admin/settlements?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch settlements");
  return res.json();
}

export async function proposeSettlement(
  invoiceId: string,
  amount: number,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/admin/invoices/${invoiceId}/settlement/propose`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ amount }),
    },
  );
  if (!res.ok) throw new Error("Failed to propose settlement");
  return res.json();
}

/** Approves and executes a pending settlement proposal. The backend is the
 * source of truth for the "not your own proposal" rule ? a 403 here (e.g.
 * the proposing admin retrying via another tab) surfaces as this error. */
export async function approveSettlement(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/admin/invoices/${invoiceId}/settlement/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
    },
  );
  if (!res.ok) {
    if (res.status === 403) {
      throw new Error("Cannot approve your own settlement proposal");
    }
    throw new Error("Failed to approve settlement");
  }
  return res.json();
}

export async function rejectAdminInvoice(
  invoiceId: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}/admin/invoices/${invoiceId}/reject`, {
    method: "POST",
    headers,
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw new Error("Failed to reject invoice");
  return res.json();
}

/* ─── Admin review queue + classification (issues #384, #468) ───────────── */

export interface PendingInvoice {
  id: string;
  title: string;
  seller: string;
  face_value: number;
  /** Alias spellings some backend versions return. */
  faceValue?: number;
  amount?: number;
  submission_date: string;
  submissionDate?: string;
  created_at?: string;
  status: string;
  document_url?: string;
  /** Sector assigned by an admin; required before approval (#468). */
  category?: string | null;
  /** Risk tier assigned by an admin; required before approval (#468). */
  risk_tier?: string | null;
}

export interface ReviewedInvoice {
  id: string;
  title: string;
  face_value: number;
  reviewed_at: string;
  rejection_reason?: string | null;
  category?: string | null;
  risk_tier?: string | null;
}

export interface ReviewedInvoicesResponse {
  invoices: ReviewedInvoice[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface InvoiceClassification {
  category: string;
  risk_tier: string;
}

/** Invoices waiting for an admin decision. Accepts a bare array or `{ invoices }`. */
export async function fetchPendingInvoices(
  token?: string,
): Promise<PendingInvoice[]> {
  const params = new URLSearchParams({ status: "pending_review" });
  const res = await fetch(`${API_BASE}/admin/invoices?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch pending invoices");
  const payload = await res.json();
  return Array.isArray(payload) ? payload : (payload.invoices ?? []);
}

export async function fetchReviewedInvoices(
  status: "approved" | "rejected",
  cursor?: string,
  token?: string,
): Promise<ReviewedInvoicesResponse> {
  const params = new URLSearchParams({ status });
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(`${API_BASE}/admin/invoices?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error(`Failed to fetch ${status} invoices`);
  return res.json();
}

export async function approveInvoice(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return approveAdminInvoice(invoiceId, token);
}

export async function rejectInvoice(
  invoiceId: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  return rejectAdminInvoice(invoiceId, reason, token);
}

/** Saves the admin-assigned category and risk tier for a pending invoice (#468). */
export async function assignInvoiceClassification(
  invoiceId: string,
  classification: InvoiceClassification,
  token?: string,
): Promise<InvoiceClassification> {
  const res = await fetch(
    `${API_BASE}/admin/invoices/${encodeURIComponent(invoiceId)}/classification`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(classification),
    },
  );
  if (!res.ok) {
    if (res.status === 403) throw new Error("Admin access required");
    throw new Error(
      await readErrorMessage(res, "Failed to save category and risk tier"),
    );
  }
  const payload = await res.json().catch(() => ({}));
  return {
    category: payload?.category ?? classification.category,
    risk_tier: payload?.risk_tier ?? classification.risk_tier,
  };
}

export interface ContractVersion {
  name: string;
  current_version: string;
  address: string;
  last_upgraded_at: string;
  compatibility_status: "current" | "outdated";
}

export interface ContractUpgrade {
  id: string;
  contract_name: string;
  from_version: string;
  to_version: string;
  upgraded_at: string;
}

export interface ContractRegistryResponse {
  contracts: ContractVersion[];
  recent_upgrades: ContractUpgrade[];
}

export interface DefaultResolution {
  invoice_id: string;
  invoice_title: string;
  declaration_date: string;
  collateral_forfeited: number;
  total_recovery_distributed: number;
  recovery_distribution_pending: boolean;
  holders: DefaultResolutionHolder[];
  dispute_form_url: string;
}

export async function fetchDefaultResolution(
  invoiceId: string,
): Promise<DefaultResolution> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/default-resolution`,
  );
  if (!res.ok) throw new Error("Failed to fetch default resolution");
  return res.json();
}
