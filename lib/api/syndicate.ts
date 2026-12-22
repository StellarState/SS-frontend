import { API_BASE, authHeaders } from "./shared";
import { readErrorMessage } from "./errors";
import type { UpcomingMaturity } from "./investments";
import type { WatchlistRegistryResponse } from "./invoices";
import type { Invoice } from "./types";

export async function fetchUpcomingMaturities(
  limit = 3,
): Promise<UpcomingMaturity[]> {
  const res = await fetch(
    `${API_BASE}/portfolio/upcoming-maturities?limit=${limit}`,
  );
  if (!res.ok) throw new Error("Failed to fetch upcoming maturities");
  return res.json();
}

/**
 * Reads the connected wallet's watchlist from the on-chain registry.
 *
 * The registry is the source of truth, so this is the only list the UI treats
 * as authoritative; a local cache is only ever an optimistic overlay on top of
 * it (see `useWatchlist`).
 */
export async function fetchWatchlistRegistry(
  address: string,
  token?: string,
): Promise<WatchlistRegistryResponse> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/watchlist?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch watchlist registry");
  return res.json();
}

/** Submits the `watch` registry call for the connected wallet. */
export async function watchInvoiceOnRegistry(
  address: string,
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/watchlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, invoice_id: invoiceId }),
  });
  if (!res.ok) throw new Error("Failed to add invoice to watchlist registry");
  return res.json();
}

/** Submits the `unwatch` registry call for the connected wallet. */
export async function unwatchInvoiceOnRegistry(
  address: string,
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const params = new URLSearchParams({ address });
  const res = await fetch(
    `${API_BASE}/watchlist/${encodeURIComponent(invoiceId)}?${params.toString()}`,
    {
      method: "DELETE",
      headers: authHeaders(token),
    },
  );
  if (!res.ok)
    throw new Error("Failed to remove invoice from watchlist registry");
  return res.json();
}

export const INVOICE_REPORT_REASONS = [
  "forged_invoice",
  "duplicate_listing",
  "issuer_misrepresentation",
  "other",
] as const;

export type InvoiceReportReason = (typeof INVOICE_REPORT_REASONS)[number];

export interface InvoiceReportStatus {
  active_reports: number;
  reported_by_wallet: boolean;
}

export async function fetchInvoiceReportStatus(
  invoiceId: string,
  wallet?: string | null,
): Promise<InvoiceReportStatus> {
  const params = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/report-status${params}`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice report status");
  return res.json();
}

export async function submitInvoiceReport(
  invoiceId: string,
  input: { reason: InvoiceReportReason; evidence_hash: string; wallet: string },
  token?: string,
): Promise<{ report_id: string; transaction_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/reports`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok)
    throw new Error(
      await readErrorMessage(res, "Failed to submit invoice report"),
    );
  return res.json();
}

export interface InvoiceReport {
  report_id: string;
  invoice_id: string;
  reason: InvoiceReportReason;
  status: "pending" | "approved" | "rejected" | "needs_more_info";
  created_at: string;
  updated_at: string;
  description?: string;
}

export interface MyReportsResponse {
  reports: InvoiceReport[];
}

export async function fetchMyInvoiceReports(
  token?: string,
): Promise<InvoiceReport[]> {
  const res = await fetch(`${API_BASE}/my-reports`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch my reports");
  const data: MyReportsResponse = await res.json();
  return data.reports;
}

export interface SyndicateMember {
  address: string;
  amount: number;
}

export interface Syndicate {
  id: string;
  invoice_id: string;
  lead: string;
  min_co_invest: number;
  target: number;
  committed: number;
  members: SyndicateMember[];
  status: "open" | "executed" | "cancelled";
}

export interface InvoiceSyndicateResponse {
  /** Whether the invoice is large enough to be funded by a syndicate. */
  eligible: boolean;
  syndicate: Syndicate | null;
}

export type SyndicateContractMethod =
  | "create_syndicate"
  | "join_syndicate"
  | "exit_syndicate"
  | "execute_syndicate";

export async function fetchInvoiceSyndicate(
  invoiceId: string,
): Promise<InvoiceSyndicateResponse> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/syndicate`,
  );
  if (!res.ok) throw new Error("Failed to fetch syndicate");
  return res.json();
}

export async function submitSyndicateCall(
  invoiceId: string,
  method: SyndicateContractMethod,
  wallet: string,
  args: { min_co_invest?: number; amount?: number } = {},
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/syndicate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, wallet, ...args }),
    },
  );
  if (!res.ok) throw new Error(`Syndicate call ${method} failed`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Invoice pools (#508)

export const REFERRAL_TIERS = ["standard", "plus", "elite"] as const;

export type ReferralTierName = (typeof REFERRAL_TIERS)[number];

export interface ReferralTierDefinition {
  tier: ReferralTierName;
  /** Cumulative referred volume needed to reach this tier. */
  threshold: number;
  /** Commission earned on referred volume, in percent. */
  commission_rate: number;
}

export interface ReferralTierStatus {
  tier: ReferralTierName;
  /** Cumulative volume invested by the investors this wallet referred. */
  cumulative_referred_volume: number;
  tiers: ReferralTierDefinition[];
}

export async function fetchReferralTier(
  wallet: string,
): Promise<ReferralTierStatus> {
  const res = await fetch(
    `${API_BASE}/referrals/${encodeURIComponent(wallet)}/tier`,
  );
  if (!res.ok) throw new Error("Failed to fetch referral tier");
  return res.json();
}

/* ─── Order book depth (#503) ─── */

export interface ExtensionProposal {
  id: string;
  invoice_id: string;
  proposed_maturity_date: string;
  reason: string;
  votes_for: number;
  votes_against: number;
  quorum: number;
  total_weight: number;
  ends_at: string;
  status: "active" | "executed" | "rejected";
}

export async function fetchExtensionProposal(
  invoiceId: string,
): Promise<ExtensionProposal | null> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/extension-proposal`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch extension proposal");
  return res.json();
}

export async function proposeExtension(
  invoiceId: string,
  body: { proposed_maturity_date: string; reason: string },
  token?: string,
): Promise<ExtensionProposal> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/extension-proposal`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok)
    throw new Error(await readErrorMessage(res, "Failed to propose extension"));
  return res.json();
}

export async function voteOnExtension(
  proposalId: string,
  body: { wallet: string; support: boolean },
  token?: string,
): Promise<ExtensionProposal> {
  const res = await fetch(
    `${API_BASE}/extension-proposals/${encodeURIComponent(proposalId)}/votes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok)
    throw new Error(await readErrorMessage(res, "Failed to submit vote"));
  return res.json();
}

// ---------------------------------------------------------------------------
// Issuer blacklist

export interface IssuerBlacklistStatus {
  is_blacklisted: boolean;
  reason: string | null;
  blacklisted_at: string | null;
}
