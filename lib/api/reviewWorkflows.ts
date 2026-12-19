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
      // Preserve the status-based fallback when there is no JSON error body.
    }
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export interface CursorPage<T> {
  items: T[];
  has_more: boolean;
  next_cursor: string | null;
}

export type ScreeningStatus = "POTENTIAL_MATCH" | "CLEARED" | "CONFIRMED";
export interface ScreeningMatch {
  id: string;
  subject_type: "person" | "business";
  masked_reference: string;
  provider: string;
  checked_at: string;
  queued_at?: string;
  match_strength: number;
  status: ScreeningStatus;
  subject_name: string;
  matched_fields: Array<{ subject_field: string; list_field: string; subject_value: string; matched_value: string; confidence: number }>;
  kyc_summary: { tier: string; status: string; submitted_at: string | null; country: string | null; documents: string[] };
  reviewer?: string | null;
  review_note?: string | null;
  reviewed_at?: string | null;
}

export function fetchScreeningQueue(filters: { status: ScreeningStatus; cursor?: string }, token: string): Promise<CursorPage<ScreeningMatch>> {
  const params = new URLSearchParams({ status: filters.status });
  if (filters.cursor) params.set("cursor", filters.cursor);
  return request(`/admin/screening?${params}`, token);
}

export function reviewScreeningMatch(id: string, decision: "clear" | "confirm", note: string, token: string): Promise<ScreeningMatch> {
  return request(`/admin/screening/${encodeURIComponent(id)}/decision`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision, note }),
  });
}

export type DisputeStatus = "open" | "assigned" | "evidence_requested" | "resolved" | "rejected";
export interface AdminDisputeCase {
  id: string;
  invoice_id: string;
  invoice_title: string;
  status: DisputeStatus;
  opened_at: string;
  sla_hours: number;
  assigned_to: string | null;
  claimant: { address: string; role: string };
  respondent: { address: string; role: string };
  invoice_summary: { amount: number; currency: string; due_date: string; status: string };
  evidence: Array<{ id: string; title: string; type: string; url: string; submitted_by: string; submitted_at: string; note: string | null }>;
  timeline: Array<{ id: string; event: string; actor: string; created_at: string; rationale?: string | null }>;
  resolution_preview: { on_chain_action: string; amount?: number | null; currency?: string | null };
}

export function fetchAdminDisputes(filters: { status?: DisputeStatus; age?: "under_sla" | "over_sla"; invoice_id?: string; cursor?: string }, token: string): Promise<CursorPage<AdminDisputeCase>> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.age) params.set("age", filters.age);
  if (filters.invoice_id) params.set("invoice_id", filters.invoice_id);
  if (filters.cursor) params.set("cursor", filters.cursor);
  return request(`/admin/disputes?${params}`, token);
}

export function actOnAdminDispute(id: string, action: "assign_to_me" | "request_evidence" | "resolve" | "reject", rationale: string, token: string): Promise<AdminDisputeCase> {
  return request(`/admin/disputes/${encodeURIComponent(id)}/actions`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, rationale }),
  });
}

export type NegotiatedOfferStatus = "pending" | "accepted" | "rejected" | "cancelled" | "expired";
export interface SecondaryOffer {
  id: string;
  invoice_id: string;
  invoice_title: string;
  side: "buy" | "sell";
  direction: "incoming" | "outgoing";
  creator: string;
  counterparty: string | null;
  price_per_fraction: number;
  fair_value_per_fraction: number;
  quantity: number;
  expires_at: string;
  status: NegotiatedOfferStatus;
  created_at: string;
  note?: string | null;
}

export interface OfferQuote {
  fair_value_per_fraction: number;
  available_quantity: number;
  maturity_date: string;
}

export interface SignedOfferIntent {
  offer_id: string;
  unsigned_xdr: string;
  network: "mainnet" | "testnet";
}

export function fetchNegotiatedOffers(filters: { direction: "incoming" | "outgoing"; status?: NegotiatedOfferStatus }, token?: string): Promise<SecondaryOffer[]> {
  const params = new URLSearchParams({ direction: filters.direction });
  if (filters.status) params.set("status", filters.status);
  return request(`/marketplace/offers?${params}`, token);
}

export function fetchOfferQuote(invoiceId: string, token?: string): Promise<OfferQuote> {
  return request(`/marketplace/offers/quote?invoice_id=${encodeURIComponent(invoiceId)}`, token);
}

export function createOfferIntent(input: { invoice_id: string; side: "buy" | "sell"; counterparty?: string; price_per_fraction: number; quantity: number; expires_at: string; note?: string }, token: string): Promise<SignedOfferIntent> {
  return request("/marketplace/offers/intent", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function submitSignedOffer(offerId: string, signedXdr: string, token: string): Promise<SecondaryOffer> {
  return request(`/marketplace/offers/${encodeURIComponent(offerId)}/submit`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signed_xdr: signedXdr }),
  });
}

export function createOfferAcceptanceIntent(offerId: string, token: string): Promise<SignedOfferIntent> {
  return request(`/marketplace/offers/${encodeURIComponent(offerId)}/accept/intent`, token, { method: "POST" });
}

export function submitSignedOfferAcceptance(offerId: string, signedXdr: string, token: string): Promise<SecondaryOffer> {
  return request(`/marketplace/offers/${encodeURIComponent(offerId)}/accept`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signed_xdr: signedXdr }),
  });
}

export function rejectNegotiatedOffer(offerId: string, note: string, token: string): Promise<SecondaryOffer> {
  return request(`/marketplace/offers/${encodeURIComponent(offerId)}/reject`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
}

export function cancelNegotiatedOffer(offerId: string, token: string): Promise<SecondaryOffer> {
  return request(`/marketplace/offers/${encodeURIComponent(offerId)}/cancel`, token, { method: "POST" });
}

export interface UnderwriterProfile {
  address: string;
  display_name: string | null;
  total_capacity: number;
  active_cover: number;
  settled_invoices: number;
  defaulted_invoices: number;
  active_cover_count: number;
  losses_absorbed: number;
  stakes: Array<{ invoice_id: string; invoice_title: string; amount: number; status: "active" | "released" | "absorbed"; created_at: string }>;
  slashing_history: Array<{ id: string; invoice_id: string; amount: number; reason: string; created_at: string }>;
  followed: boolean;
  alerts_enabled: boolean;
}

export function fetchUnderwriterProfile(address: string, viewer?: string | null): Promise<UnderwriterProfile> {
  const params = new URLSearchParams();
  if (viewer) params.set("viewer", viewer);
  return request(`/underwriters/${encodeURIComponent(address)}/profile?${params}`);
}

export function updateUnderwriterFollow(address: string, input: { followed: boolean; alerts_enabled: boolean }, token: string): Promise<UnderwriterProfile> {
  return request(`/investor/underwriters/${encodeURIComponent(address)}/follow`, token, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
