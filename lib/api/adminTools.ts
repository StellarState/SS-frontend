import { API_BASE, ApiError, authHeaders } from "@/lib/api/shared";
import type { DiscountRateValue, RiskWeightValue } from "@/lib/adminPricingRules";
export type { DiscountRateValue, RiskWeightValue };

export interface RiskWeightFactor extends RiskWeightValue {
  label: string;
  description: string;
}

export interface RiskWeightVersion {
  version: number;
  author: string;
  created_at: string;
  note: string;
  factors: RiskWeightFactor[];
}

export interface RiskWeightsResponse {
  version: number;
  required_total: number;
  factors: RiskWeightFactor[];
  history: RiskWeightVersion[];
}

export interface RiskWeightImpactPreview {
  sample_size: number;
  score_bands: Array<{ band: string; before_count: number; after_count: number }>;
  sample: Array<{ invoice_id: string; title: string; before_score: number; after_score: number }>;
}

export interface DiscountRateRow extends DiscountRateValue {
  tenor_label: string;
}

export interface DiscountRateSchedule {
  id: string;
  effective_from: string;
  note: string;
  author: string;
  created_at: string;
  rates: DiscountRateRow[];
}

export interface DiscountRatesResponse {
  risk_tiers?: string[];
  tenor_bands?: Array<{ tenor_days: number; label: string }>;
  current_rates: DiscountRateRow[];
  effective_from: string;
  scheduled_changes: DiscountRateSchedule[];
  history: DiscountRateSchedule[];
}

export interface DiscountQuotePreview {
  currency?: string;
  current: { discount_amount: number; payout_amount: number; rate_percentage: number };
  proposed: { discount_amount: number; payout_amount: number; rate_percentage: number };
}

export interface CursorPage<T> {
  items: T[];
  has_more: boolean;
  next_cursor: string | null;
}

export type PayoutAttemptStatus = "failed" | "pending" | "unmatched";

export interface PayoutAttempt {
  id: string;
  invoice_id: string;
  invoice_title: string;
  investor_address: string;
  amount: number;
  currency: string;
  status: Exclude<PayoutAttemptStatus, "unmatched">;
  attempt_count: number;
  max_attempts: number;
  last_error: string | null;
  tx_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface PayoutAttemptSummary {
  failed_total: number;
  pending_total: number;
  unmatched_total: number;
  oldest_created_at: string | null;
}

export interface PayoutAttemptsResponse extends CursorPage<PayoutAttempt> {
  summary: PayoutAttemptSummary;
}

export interface UnmatchedPayment {
  id: string;
  amount: number;
  currency: string;
  source: string;
  reference: string | null;
  tx_hash: string;
  received_at: string;
}

export interface PayoutRetryPreview {
  fee_amount: number;
  currency: string;
  attempt_count: number;
  max_attempts: number;
  requires_escalation: boolean;
}

export type SuspiciousSignalType =
  | "document_hash"
  | "invoice_number_debtor"
  | "abnormal_amount"
  | "recent_account";
export type SuspiciousReviewStatus = "pending" | "held" | "released" | "rejected";

export interface SuspiciousSignal {
  type: SuspiciousSignalType;
  description: string;
  matched_invoice_id?: string | null;
  matched_invoice_title?: string | null;
  confidence?: number | null;
}

export interface SuspiciousInvoice {
  id: string;
  title: string;
  issuer_address: string;
  invoice_number: string | null;
  debtor_name: string | null;
  amount: number;
  currency: string;
  status: SuspiciousReviewStatus;
  submitted_at: string;
  held_at: string | null;
  signals: SuspiciousSignal[];
  comparison?: {
    invoice_id: string;
    title: string;
    invoice_number: string | null;
    debtor_name: string | null;
    amount: number;
    currency: string;
    issuer_address: string;
    submitted_at: string;
    document_hash: string | null;
  } | null;
}

export interface SuspiciousInvoicesResponse extends CursorPage<SuspiciousInvoice> {
  pending_review_count: number;
}

function jsonHeaders(token: string): HeadersInit {
  return { "Content-Type": "application/json", ...authHeaders(token) };
}

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders(token),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    let message = `Admin request failed (${response.status})`;
    try {
      const payload = await response.json();
      if (typeof payload?.message === "string") message = payload.message;
      else if (typeof payload?.error === "string") message = payload.error;
    } catch {
      // Keep the status-based fallback for an empty or non-JSON response.
    }
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export function fetchRiskWeights(token: string): Promise<RiskWeightsResponse> {
  return request("/admin/risk-weights", token);
}

export function previewRiskWeights(
  weights: RiskWeightValue[],
  token: string,
): Promise<RiskWeightImpactPreview> {
  return request("/admin/risk-weights/preview", token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify({ weights }),
  });
}

export function publishRiskWeights(
  input: { weights: RiskWeightValue[]; note: string },
  token: string,
): Promise<RiskWeightsResponse> {
  return request("/admin/risk-weights/publish", token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify(input),
  });
}

export function restoreRiskWeightVersion(
  version: number,
  note: string,
  token: string,
): Promise<RiskWeightsResponse> {
  return request(`/admin/risk-weights/versions/${version}/restore`, token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify({ note }),
  });
}

export function fetchDiscountRates(token: string): Promise<DiscountRatesResponse> {
  return request("/admin/discount-rates", token);
}

export function updateDiscountRates(
  input: { rates: DiscountRateValue[]; effective_from: string; note: string },
  token: string,
): Promise<DiscountRatesResponse> {
  return request("/admin/discount-rates", token, {
    method: "PUT",
    headers: jsonHeaders(token),
    body: JSON.stringify(input),
  });
}

export function previewDiscountQuote(
  input: { amount: number; risk_tier: string; tenor_days: number; rates: DiscountRateValue[] },
  token: string,
): Promise<DiscountQuotePreview> {
  return request("/admin/discount-rates/quote-preview", token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify(input),
  });
}

export function fetchPayoutAttempts(
  filters: { status: "failed" | "pending"; cursor?: string },
  token: string,
): Promise<PayoutAttemptsResponse> {
  const params = new URLSearchParams({ status: filters.status });
  if (filters.cursor) params.set("cursor", filters.cursor);
  return request(`/admin/payout-attempts?${params}`, token);
}

export function fetchUnmatchedPayments(
  cursor: string | undefined,
  token: string,
): Promise<CursorPage<UnmatchedPayment>> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  return request(`/admin/payout-attempts/unmatched?${params}`, token);
}

export function previewPayoutRetry(id: string, token: string): Promise<PayoutRetryPreview> {
  return request(`/admin/payout-attempts/${encodeURIComponent(id)}/retry-preview`, token, { method: "POST" });
}

export function retryPayoutAttempt(
  id: string,
  token: string,
): Promise<{ success: boolean; tx_hash?: string | null }> {
  return request(`/admin/payout-attempts/${encodeURIComponent(id)}/retry`, token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify({}),
  });
}

export function matchUnmatchedPayment(
  paymentId: string,
  invoiceId: string,
  token: string,
): Promise<{ success: boolean }> {
  return request(`/admin/payout-attempts/unmatched/${encodeURIComponent(paymentId)}/match`, token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify({ invoice_id: invoiceId }),
  });
}

export function fetchSuspiciousInvoices(
  filters: { signal_type?: SuspiciousSignalType; status?: SuspiciousReviewStatus; cursor?: string },
  token: string,
): Promise<SuspiciousInvoicesResponse> {
  const params = new URLSearchParams();
  if (filters.signal_type) params.set("signal_type", filters.signal_type);
  if (filters.status) params.set("status", filters.status);
  if (filters.cursor) params.set("cursor", filters.cursor);
  return request(`/admin/suspicious-invoices?${params}`, token);
}

export function reviewSuspiciousInvoice(
  id: string,
  action: "hold" | "release" | "reject",
  note: string,
  token: string,
): Promise<{ success: boolean; issuer_notified: boolean }> {
  return request(`/admin/suspicious-invoices/${encodeURIComponent(id)}/${action}`, token, {
    method: "POST",
    headers: jsonHeaders(token),
    body: JSON.stringify({ note, notify_issuer: true }),
  });
}
