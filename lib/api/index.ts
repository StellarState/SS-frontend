import { ApiError as RequestApiError } from "./shared";
import { requestJson } from "./request";
import { env } from "@/lib/env";
import { parseInvestError } from "@/lib/investCurrency";
import {
  arrayField,
  arrayFrom,
  asRecord,
  booleanField,
  enumField,
  firstDefined,
  isRecord,
  nullableNumberField,
  nullableStringField,
  numberField,
  optionalBooleanField,
  optionalNumberField,
  optionalStringField,
  recordField,
  stringField,
  stringFrom,
} from "@/lib/unknown";
import { idempotencyHeaders } from "@/lib/idempotency";
import type { InvestmentPosition } from "@/lib/portfolio";
import type { KycTier } from "@/lib/kycTier";
import type { IssuerProfile } from "@/lib/issuers";
import type { VaultReconciliationData } from "@/lib/analytics/vaultReconciliation";
import type {
  NettingAgreement,
  NettingDirection,
  NettingInvoice,
  NettingParty,
} from "@/lib/analytics/netting";
import type { RateAuctionData } from "@/lib/analytics/rateAuction";

export type { KycTier, IssuerProfile };

export interface Invoice {
  id: string;
  title: string;
  seller: string;
  amount: number;
  raised: number;
  investor_count: number;
  status:
    | "draft"
    | "pending"
    | "open"
    | "funded"
    | "settled"
    | "rejected"
    | "defaulted"
    | "cancelled";
  due_date: string;
  yield_percentage?: number;
  /** Price of one fraction in XLM; the calculator assumes 1 XLM when absent. */
  fraction_price?: number;
  /** Minimum investment amount in XLM required for this invoice (#436). */
  min_investment?: number;
  /** Amount the invoice must raise before it can proceed (#462). */
  min_funding_threshold?: number | null;
  /** Maximum the invoice will accept; falls back to `amount` when absent (#462). */
  max_funding_cap?: number | null;
  rejection_reason?: string;
  /** Risk grade (A = safest). Used to gate investing by suitability tier (#391). */
  risk_rating?: { tier: "A" | "B" | "C" | "D"; score?: number };
  /** Industry sector, for the marketplace taxonomy filter (#420). */
  category?: string;
  /** Coarser risk grouping derived from `risk_rating.tier` (#420). */
  risk_tier?: string;
  /** Geographic region of the underlying receivable (#420). */
  region?: string;
  /** Free-form tags chosen by the issuer at publish time (#420). */
  tags?: string[];
  /** When the invoice reached `funded`, for the 24h velocity window (#421). */
  funded_at?: string | null;
  /** When the invoice settled; present only on settled invoices (#423). */
  settled_at?: string | null;
  /** Amount committed in the 24h before now, for the velocity badge (#421). */
  raised_last_24h?: number;
  /** Human-facing invoice number used by search results (#294). */
  invoice_number?: string;
  /** Creation timestamp, used by search/sort helpers (#294). */
  created_at?: string;
  has_more: boolean;
  next_cursor: string | null;
  /** Issuer reputation 0-100; absent when the issuer has no settlement history. */
  issuer_score?: number;
  /** Settlement maturity date once an invoice is funded (issue #314). Optional
   * because older backend responses may not populate it yet — UI must
   * degrade gracefully when absent rather than assume it's always present. */
  maturity_date?: string | null;
  /** Late penalty accrued on-chain after the grace period (issue #498). */
  late_penalty_accrued?: number | null;
  /** Sector yield benchmark returned alongside the list, for the card chip (#530). */
  sector_benchmark?: SectorBenchmark | null;
  /** Optional compliance hold returned by the invoice API. */
  greylist?: { reason?: string | null; clears_at?: string | null } | null;
  /** Optional attestation counts used by the marketplace verification filter (#605). */
  attestation_summary?: { verified?: number; total?: number; invalidated?: number } | null;
  /** Debtor identity used by the status badge and issuer-side gate (#606). */
  debtor_hash?: string | null;
  debtor_id?: string | null;
  /** Optional tranche state returned for invoices using the tranche contract. */
  tranche_status?: {
    senior_pct: number;
    junior_pct: number;
    senior_filled: number;
    junior_filled: number;
    junior_yield_premium_bps: number;
    is_settled: boolean;
  } | null;
  impact_report?: {
    type: "environmental" | "social" | "governance" | "combined";
    metrics_hash: string;
    verified: boolean;
    submitted_at?: string;
  } | null;
  /** Current debtor address obligated on this invoice (#590). */
  debtor?: string | null;
  /** Whether the invoice is currently under dispute (#590). */
  is_disputed?: boolean;
  /** Whether the invoice is currently settling (#590). */
  is_settling?: boolean;
  /** On-chain issuer tier for marketplace card display (#604). */
  issuer_tier?: import("@/lib/issuers").IssuerTierName | null;
  /** Whether the invoice has a posted seller recourse guarantee (#616). */
  has_recourse?: boolean;
  /** Optional recourse guarantee summary (#616). */
  recourse?: {
    status: "posted" | "triggered" | "released";
    guarantee_amount: number;
  } | null;
  /** Detail fields returned by the single-invoice endpoint. */
  description?: string;
  investors?: { address: string; amount: number; timestamp: string }[];
  document_url?: string | null;
  documents?: Array<string | { cid: string; type?: string; file_name?: string; size?: number }>;
  guarantee_percentage?: number | null;
  cover_percentage?: number | null;
  collateral_amount?: number | null;
}

/** Sector average yield and how many invoices it was computed from (#530). */
export interface SectorBenchmark {
  sector_avg_yield: number | null;
  sample_size: number;
}

/** Category tabs on the marketplace homepage (#452). */
export const INVOICE_CATEGORIES = [
  "all",
  "trade_finance",
  "real_estate",
  "sme",
] as const;

export type InvoiceCategory = (typeof INVOICE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<InvoiceCategory, string> = {
  all: "All",
  trade_finance: "Trade Finance",
  real_estate: "Real Estate",
  sme: "SME",
};

/**
 * Maps an invoice's raw category onto a known tab, defaulting to `all`.
 *
 * Backends spell the same sector several ways ("trade_finance",
 * "trade-finance", "Trade Receivable"), and the resale endpoint uses its own
 * taxonomy (`trade_receivable`, `supply_chain`, `promissory_note`, …). Those
 * collapse into the three tabs investors actually browse by.
 */
export function resolveInvoiceCategory(
  raw: unknown,
): Exclude<InvoiceCategory, "all"> | null {
  const v = String(raw ?? "")
    .toLowerCase()
    .replace(/[-\s]+/g, "_");
  if (!v) return null;
  if (
    v.includes("trade") ||
    v.includes("receivable") ||
    v.includes("supply_chain")
  ) {
    return "trade_finance";
  }
  if (
    v.includes("real_estate") ||
    v.includes("property") ||
    v.includes("mortgage")
  ) {
    return "real_estate";
  }
  if (
    v.includes("sme") ||
    v.includes("small") ||
    v.includes("promissory") ||
    v.includes("service") ||
    v.includes("equipment") ||
    v.includes("lease")
  ) {
    return "sme";
  }
  return null;
}

export interface InvoiceDetail extends Invoice {
  description: string;
  /** Alias spellings some backend versions return for the fields above. */
  face_value?: number;
  faceValue?: number;
  funding_deadline?: string;
  fundingDeadline?: string;
  document_cid?: string;
  documentCid?: string;
  terms?: string;
  /** Governing legal terms version for the invoice, when supplied by the API. */
  terms_version?: string;
  investors: { address: string; amount: number; timestamp: string }[];
  document_url: string;
  guarantee_percentage?: number | null;
  cover_percentage?: number | null;
  collateral_amount?: number | null;
  /** Any supporting documents beyond the primary one. */
  documents?: Array<string | { cid: string; type?: string; file_name?: string; size?: number }>;
  early_repayment?: {
    amount: number;
    original_maturity_date: string;
    new_settlement_date: string;
  };
  risk_rating?: {
    tier: "A" | "B" | "C" | "D";
    score?: number;
    breakdown?: {
      seller_history: number;
      invoice_age: number;
      amount: number;
      sector: number;
    };
  };
}

export interface IssuerCreditScore {
  tier: "C" | "B" | "A" | "AA" | "AAA";
  score: number;
  factors: Record<string, number>;
}

export async function fetchIssuerCreditScore(
  wallet: string,
): Promise<IssuerCreditScore | null> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(wallet)}/credit-score`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch issuer credit score");
  return res.json();
}

export interface DynamicYieldResponse {
  current_rate: number;
  base_rate: number;
  settlement_count: number;
  adjustment_history: { rate: number; effective_at: string; reason?: string }[];
}

export async function fetchDynamicYield(
  wallet: string,
): Promise<DynamicYieldResponse | null> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(wallet)}/dynamic-yield`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch issuer yield history");
  return res.json();
}

export interface InvoicesResponse {
  invoices: Invoice[];
  has_more: boolean;
  next_cursor: string | null;
}

export type ActivityEventType =
  | "investment"
  | "secondary_buy"
  | "secondary_sell"
  | "transfer"
  | "settlement"
  | "kyc_submitted"
  | "kyc_approved"
  | "kyc_rejected";

export interface ActivityEvent {
  id: string;
  type: ActivityEventType;
  description: string;
  amount: number | null;
  currency: string;
  timestamp: string;
  related_id: string | null;
  metadata: Record<string, unknown>;
}

export interface ActivityResponse {
  events: ActivityEvent[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface PortfolioSummary {
  total_invested: number;
  total_yield_earned: number;
  active_holdings_count: number;
}

export interface UpcomingMaturity {
  invoice_id: string;
  title: string;
  amount: number;
  due_date: string;
  days_remaining: number;
}

/**
 * One row from the on-chain watchlist registry (#474).
 *
 * The registry contract keys entries by investor address; the backend indexes
 * it and exposes it over HTTP, which is why the address is an explicit input
 * to every call below rather than being inferred from a session.
 */
export interface WatchlistRegistryEntry {
  invoice_id: string;
  added_at: string;
  /** Status the investor last acknowledged for this invoice. */
  last_seen_status?: Invoice["status"] | null;
  /** When the registry observed the invoice's most recent transition. */
  last_state_change_at?: string | null;
}

export interface WatchlistRegistryResponse {
  items: WatchlistRegistryEntry[];
}

export interface BusinessDetails {
  company_name: string;
  registration_number: string;
  country: string;
  address: string;
}

export interface DirectorDetails {
  name: string;
  id_document_url: string;
  date_of_birth: string;
}

export interface RegulatoryDocuments {
  certificate_of_incorporation_url: string;
  tax_id_url: string;
  bank_statement_url: string;
}

export interface KycSubmission {
  business_details: BusinessDetails;
  director_details: DirectorDetails;
  regulatory_documents: RegulatoryDocuments;
}

export interface BusinessKycStatus {
  status: "pending" | "approved" | "rejected" | "not_started";
  submitted_at: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
}

/** Admin/user KYC state, as shown in the admin users table. Distinct from the
 * business-KYC `BusinessKycStatus` document status above. */
export type KycStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "flagged"
  | "not_submitted";

const API_BASE = env.NEXT_PUBLIC_API_URL ?? "/api";

/**
 * Raised by API helpers when the server reports the resource is absent, so
 * callers can render a 404 state instead of a generic failure.
 */
export class ApiNotFoundError extends RequestApiError {
  constructor(message = "Not found") {
    super(404, message);
    this.name = "ApiNotFoundError";
  }
}

export interface FeatureComponent142Input {
  label?: string;
  metadata?: Record<string, unknown>;
}

export interface FeatureComponent142State {
  label: string;
  metadata: Record<string, unknown>;
  ready: boolean;
}

/* Placeholder helper for the generated FeatureComponent142 stub. */
function helperFunction142(label: string): string {
  return label.trim();
}

export function FeatureComponent142(
  input: FeatureComponent142Input = {},
): FeatureComponent142State {
  const label = helperFunction142(input.label ?? "New Feature 142");

  return {
    label,
    metadata: input.metadata ?? {},
    ready: label.length > 0,
  };
}

export async function fetchInvoices(
  cursor?: string,
  paramsObj?: Record<string, string>,
  signal?: AbortSignal,
): Promise<InvoicesResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (paramsObj) {
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
  }
  return requestJson<InvoicesResponse>(`/invoices?${params}`, {
    errorMessage: "Failed to fetch invoices", signal,
  });
}

export async function fetchInvoiceDetail(id: string, signal?: AbortSignal): Promise<InvoiceDetail> {
  return requestJson<InvoiceDetail>(`/invoices/${encodeURIComponent(id)}`, {
    signal,
    mapError: (response) => response.status === 404
      ? new ApiNotFoundError("Invoice not found")
      : new RequestApiError(response.status, "Failed to fetch invoice detail"),
  });
}

/** Fetches a public issuer profile, including its full invoice history. */
export async function fetchIssuerProfile(id: string): Promise<IssuerProfile> {
  const res = await fetch(`${API_BASE}/issuers/${encodeURIComponent(id)}`);
  if (res.status === 404) throw new ApiNotFoundError("Issuer not found");
  if (!res.ok) throw new Error("Failed to fetch issuer profile");
  return res.json();
}

/** Protocol-wide status, including the minimum investment floor the contract
 * enforces (issue #116) ? must be read from here rather than hardcoded, since
 * it can change independently of any one invoice. */
export async function fetchProtocolStatus(): Promise<ProtocolStatus> {
  const res = await fetch(`${API_BASE}/protocol/status`);
  if (!res.ok) throw new Error("Failed to fetch protocol status");
  return res.json();
}

export interface XlmUsdRate {
  rate: number;
}

/** Live XLM/USD exchange rate for the currency toggle. */
export async function fetchXlmUsdRate(): Promise<XlmUsdRate> {
  const res = await fetch(`${API_BASE}/rates/xlm-usd`);
  if (!res.ok) throw new Error("Failed to fetch XLM/USD rate");
  return res.json();
}

/**
 * FX oracle rates for the display-currency toggle (#504): the value of 1 XLM
 * in USDC, EURC and NGNC, plus when the oracle last updated.
 */
export interface FxRatesResponse {
  rates: { USD?: number; EUR?: number; NGN?: number };
  updated_at: string;
}

export async function fetchFxRates(): Promise<FxRatesResponse> {
  const res = await fetch(`${API_BASE}/rates/fx`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch FX rates");
  return res.json();
}

export interface InvestInInvoiceResult {
  success: boolean;
  invested_amount: number;
  /** Soroban transaction hash for the invest call, when the backend
   * populates it (issue #310) — used to link out to the block explorer.
   * Optional so older backend responses without it degrade gracefully. */
  tx_hash?: string;
}

export async function investInInvoice(
  invoiceId: string,
  amount: number,
  currency?: string,
  trancheType?: 1 | 2,
  options?: { idempotencyKey?: string },
): Promise<InvestInInvoiceResult> {
  return requestJson<InvestInInvoiceResult>(`/invoices/${encodeURIComponent(invoiceId)}/invest`, {
    method: "POST",
    // One key per invest intent, reused on retry (#880, docs/IDEMPOTENCY.md).
    headers: idempotencyHeaders(options?.idempotencyKey),
    json: {
      amount,
      ...(currency ? { currency } : {}),
      ...(trancheType ? { tranche_type: trancheType } : {}),
    },
    errorMessage: "Investment failed",
    mapError: currency
      ? async (response) => parseInvestError(await response.json().catch(() => null))
      : undefined,
  });
}

export async function fetchActivity(
  cursor?: string,
  type?: ActivityEventType,
  startDate?: string,
  endDate?: string,
): Promise<ActivityResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (type) params.set("type", type);
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  const res = await fetch(`${API_BASE}/activity?${params}`);
  if (!res.ok) throw new Error("Failed to fetch activity");
  return res.json();
}

export async function fetchPortfolioSummary(): Promise<PortfolioSummary> {
  const res = await fetch(`${API_BASE}/portfolio/summary`);
  if (!res.ok) throw new Error("Failed to fetch portfolio summary");
  return res.json();
}

export async function fetchRecentActivity(limit = 5): Promise<ActivityEvent[]> {
  const res = await fetch(
    `${API_BASE}/portfolio/recent-activity?limit=${limit}`,
  );
  if (!res.ok) throw new Error("Failed to fetch recent activity");
  return res.json();
}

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

/** Business/director KYC (KycOnboarding). Distinct from the seller
 * document-upload flow's `submitKyc`, which posts multipart FormData
 * instead of a JSON body. */
export async function submitBusinessKyc(
  data: KycSubmission,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/kyc/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to submit KYC");
  return res.json();
}

export async function fetchKycStatus(): Promise<BusinessKycStatus> {
  const res = await fetch(`${API_BASE}/kyc/status`);
  if (!res.ok) throw new Error("Failed to fetch KYC status");
  return res.json();
}

/* ─── Issuer KYC documents (issue #469) ─────────────────────────────────── */

export const KYC_DOCUMENT_TYPES = [
  "business_registration",
  "director_id",
  "proof_of_address",
] as const;

export type KycDocumentType = (typeof KYC_DOCUMENT_TYPES)[number];

export type KycDocumentState = "pending" | "approved" | "rejected" | "expired";

export interface KycDocumentStatus {
  type: KycDocumentType;
  status: KycDocumentState;
  submitted_at: string | null;
  /** When an admin approved the document. */
  verified_at: string | null;
  /** When an approved document stops being valid. */
  expires_at: string | null;
  rejection_reason: string | null;
}

const KYC_DOCUMENT_STATES: KycDocumentState[] = [
  "pending",
  "approved",
  "rejected",
  "expired",
];

function normalizeKycDocument(input: unknown): KycDocumentStatus | null {
  const raw = asRecord(input);
  const type = firstDefined(raw, ["type", "document_type", "documentType"]);
  const knownType = KYC_DOCUMENT_TYPES.find((option) => option === type);
  if (!knownType) return null;
  const rawStatus = stringField(raw, ["status"]).toLowerCase();
  return {
    type: knownType,
    status:
      KYC_DOCUMENT_STATES.find((option) => option === rawStatus) ?? "pending",
    submitted_at: nullableStringField(raw, ["submitted_at", "submittedAt"]),
    verified_at: nullableStringField(raw, [
      "verified_at",
      "verifiedAt",
      "reviewed_at",
    ]),
    expires_at: nullableStringField(raw, [
      "expires_at",
      "expiresAt",
      "expiry_date",
    ]),
    rejection_reason: nullableStringField(raw, [
      "rejection_reason",
      "rejectionReason",
      "reason",
    ]),
  };
}

/** Verification state of each issuer KYC document. Unknown types are dropped. */
export async function fetchKycDocuments(
  token?: string,
): Promise<KycDocumentStatus[]> {
  const res = await fetch(`${API_BASE}/kyc/documents`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch KYC documents");
  const payload = await res.json();
  const docs = Array.isArray(payload) ? payload : (payload.documents ?? []);
  return docs
    .map(normalizeKycDocument)
    .filter(
      (d: KycDocumentStatus | null): d is KycDocumentStatus => d !== null,
    );
}

/**
 * Replaces a rejected or expired document with a newly uploaded one. The
 * backend resets the document to `pending`; that is assumed if it omits it.
 */
export async function resubmitKycDocument(
  type: KycDocumentType,
  documentUrl: string,
  token?: string,
): Promise<KycDocumentStatus> {
  const res = await fetch(
    `${API_BASE}/kyc/documents/${encodeURIComponent(type)}/resubmit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ document_url: documentUrl }),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to resubmit document"));
  }
  const payload = await res.json().catch(() => null);
  return (
    normalizeKycDocument({
      type,
      ...payload,
      status: payload?.status ?? "pending",
    }) ?? {
      type,
      status: "pending",
      submitted_at: new Date().toISOString(),
      verified_at: null,
      expires_at: null,
      rejection_reason: null,
    }
  );
}

export async function uploadDocument(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("Failed to upload document");
  return res.json();
}

export interface PublishInvoiceInput {
  title: string;
  description: string;
  faceValue: number;
  fundingDeadline: string;
  documentCid: string;
  /** Optional recurring-client fields saved in invoice templates (#609). */
  debtor?: string;
  terms?: string;
}

export interface PublishInvoiceResult {
  id: string;
}

export async function publishInvoice(
  input: PublishInvoiceInput,
  token?: string,
): Promise<PublishInvoiceResult> {
  const res = await fetch(`${API_BASE}/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to publish invoice");
  return res.json();
}

export interface UpdateInvoiceInput {
  title?: string;
  description?: string;
  faceValue?: number;
  fundingDeadline?: string;
  documentCid?: string;
}

/** Partial update of a draft invoice from the edit form. */
export async function updateInvoice(
  invoiceId: string,
  input: UpdateInvoiceInput,
  token?: string,
): Promise<InvoiceDetail> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) throw new Error("Failed to update invoice");
  return res.json();
}

export interface PortfolioResponse {
  positions: InvestmentPosition[];
}

export async function fetchPortfolio(): Promise<PortfolioResponse> {
  const res = await fetch(`${API_BASE}/investor/portfolio`);
  if (!res.ok) throw new Error("Failed to fetch portfolio");
  return res.json();
}

export interface SellerDashboardData {
  total_invoices: number;
  total_funded: number;
  total_settled: number;
  total_raised: number;
  invoices: Invoice[];
  display_name?: string | null;
  displayName?: string | null;
  avatar_url?: string | null;
  avatarUrl?: string | null;
}

export async function fetchSellerDashboard(): Promise<SellerDashboardData> {
  const res = await fetch(`${API_BASE}/seller/analytics`);
  if (!res.ok) throw new Error("Failed to fetch seller dashboard");
  return res.json();
}

export async function submitKyc(data: FormData): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/kyc/submit`, {
    method: "POST",
    body: data,
  });
  if (!res.ok) throw new Error("KYC submission failed");
  return res.json();
}

export type SellerKycStatusValue =
  | "pending"
  | "rejected"
  | "approved"
  | "requires_resubmission"
  | "not_submitted";

export interface SellerKycSubmission {
  fullName: string;
  country: string;
  idType: string;
}

export interface SellerKycStatus {
  status: SellerKycStatusValue;
  rejection_reason?: string | null;
  rejectionReason?: string | null;
  reason?: string | null;
  previousSubmission?: SellerKycSubmission | null;
}

const SELLER_KYC_STATUS_VALUES: SellerKycStatusValue[] = [
  "pending",
  "rejected",
  "approved",
  "requires_resubmission",
  "not_submitted",
];

function normalizeSellerKycStatus(input: unknown): SellerKycStatus {
  const raw = asRecord(input);
  const submission = recordField(raw, [
    "previous_submission",
    "previousSubmission",
  ]);
  return {
    status: enumField(
      raw,
      ["status", "kyc_status", "kycStatus"],
      SELLER_KYC_STATUS_VALUES,
      "not_submitted",
    ),
    rejection_reason: nullableStringField(raw, [
      "rejection_reason",
      "rejectionReason",
      "reason",
    ]),
    previousSubmission: submission
      ? {
          fullName: stringField(submission, ["full_name", "fullName"]),
          country: stringField(submission, ["country"]),
          idType: stringField(submission, ["id_type", "idType"]),
        }
      : null,
  };
}

export async function fetchSellerKycStatus(
  token?: string,
): Promise<SellerKycStatus> {
  const res = await fetch(`${API_BASE}/kyc/status`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch KYC status");
  return normalizeSellerKycStatus(await res.json());
}

/**
 * On-chain KYC tier status (#475).
 *
 * The `kyc_tier` contract records the tier for each investor address and the
 * registrar keeps the running commitment totals used here; the backend exposes
 * a read-only view of it. The wallet address is therefore an explicit input —
 * the tier is a property of the address, not of this browser session.
 */
export interface KycTierStatus {
  address: string;
  tier: KycTier;
  /** Total committed across all invoices, in XLM. */
  cumulative_invested: number;
  /** Largest single-invoice commitment held, in XLM. */
  largest_commitment: number;
  /** Per-invoice cap at this tier; `null` when uncapped. */
  per_invoice_limit?: number | null;
  /** Cumulative cap at this tier; `null` when uncapped. */
  cumulative_limit?: number | null;
  updated_at: string;
}

export async function fetchKycTierStatus(
  address: string,
  token?: string,
): Promise<KycTierStatus> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/kyc/tier?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch KYC tier status");
  return res.json();
}

export type NotificationEventType =
  | "new_invoice"
  | "funding_milestone"
  | "settlement"
  | "invoice_funded"
  | "invoice_settled"
  | "invoice_rejected"
  | "deadline_extended"
  | "invoice_matured"
  | "payout"
  | "dispute"
  | "security";
export type NotificationChannel = "email" | "in_app";

export async function updateNotificationPreference(
  eventType: NotificationEventType,
  channel: NotificationChannel,
  enabled: boolean,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/notifications/preferences/${eventType}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, enabled }),
    },
  );
  if (!res.ok) throw new Error("Failed to update notification preference");
  return res.json();
}

/* ─── Notification centre (issue #283) ──────────────────────────────────── */

export interface NotificationItem {
  id: string;
  /** Short notification title, e.g. "Invoice fully funded". */
  title?: string;
  /** Alternative message field some backend versions return. */
  message?: string;
  /** Optional longer body text. */
  body?: string;
  /** Notification category, used for icons and deep links. */
  type?: string;
  /** Invoice this notification refers to, when applicable. */
  invoice_id?: string | null;
  /** Where clicking the notification should navigate, e.g. /marketplace/123. */
  link?: string;
  read: boolean;
  /** snake_case alias emitted by some backend versions. */
  is_read?: boolean;
  created_at?: string;
  /** camelCase alias emitted by some components. */
  createdAt?: string;
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const res = await fetch(`${API_BASE}/notifications`);
  if (!res.ok) throw new Error("Failed to fetch notifications");
  const payload = await res.json();
  const raw = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.notifications)
      ? payload.notifications
      : [];
  return sortNotificationsByRecency(raw.map(normalizeNotification));
}

export async function fetchUnreadCount(): Promise<{ count: number }> {
  const res = await fetch(`${API_BASE}/notifications/unread-count`);
  if (!res.ok) throw new Error("Failed to fetch unread count");
  return res.json();
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/notifications/${notificationId}/read`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to mark notification as read");
  return res.json();
}

export async function markAllNotificationsAsRead(): Promise<{
  success: boolean;
}> {
  const res = await fetch(`${API_BASE}/notifications/read-all`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to mark all notifications as read");
  return res.json();
}

/* ─── Settled-invoice pro-rata returns (issue #284) ─────────────────────── */

export interface InvoiceReturnRow {
  investor_wallet: string;
  /** Share of the invoice principal, in percent (0–100). */
  share_percentage: number;
  principal_invested: number;
  return_amount: number;
  net_profit: number;
}

export interface InvoiceReturnsResponse {
  invoice_id: string;
  /** Backend calculation method the frontend must mirror in tooltips. */
  calculation: "floor_division" | string;
  settled_at: string;
  total_return_amount: number;
  returns: InvoiceReturnRow[];
}

export async function fetchInvoiceReturns(
  invoiceId: string,
): Promise<InvoiceReturnsResponse> {
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/returns`);
  if (!res.ok) throw new Error("Failed to fetch invoice returns");
  return res.json();
}

/* ─── Interim (partial) settlement payments (issue #478) ─────────────────── */

/** One instalment the issuer has paid against a funded invoice. */
export interface InterimPayment {
  id: string;
  amount: number;
  /** ISO 8601 timestamp of the payment. */
  paid_at: string;
  tx_hash?: string | null;
  /** Contract flag on the payment that closes the invoice. */
  is_final?: boolean | null;
}

export interface InterimPaymentsResponse {
  invoice_id: string;
  /** Total amount the issuer is expected to repay. */
  total_due: number;
  /** Oldest first, as returned by the contract. */
  payments: InterimPayment[];
}

/**
 * Read-only `get_interim_payments` contract query: every instalment the issuer
 * has made against a funded invoice. The backend indexes the contract, so the
 * invoice id is the only input.
 */
export async function fetchInterimPayments(
  invoiceId: string,
): Promise<InterimPaymentsResponse> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/interim-payments`,
  );
  if (!res.ok) throw new Error("Failed to fetch interim payments");
  return res.json();
}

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

export interface PayoutRecord {
  invoiceId: string;
  sellerName: string;
  amountInvested: number;
  amountReceived: number;
  yield: number;
  settledAt: string;
  /** Soroban transaction hash, when the backend provides one. */
  transaction_hash?: string;
  transactionHash?: string;
}

export interface PayoutsResponse {
  payouts: PayoutRecord[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchInvestorPayouts(
  cursor?: string,
): Promise<PayoutsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  return requestJson<PayoutsResponse>(`/investor/payouts?${params}`, {
    errorMessage: "Failed to fetch payout history",
  });
}

export interface PerformanceBond {
  amount: number;
  state: "staked" | "released" | "forfeited";
  maturity_milestone?: string | null;
  release_timestamp?: string | null;
  forfeiture_reason?: string | null;
}

export interface CreatorKeyDetail {
  id: string;
  title: string;
  creator_name: string;
  description?: string;
  price: number;
  holders_count: number;
  whitelist_enabled: boolean;
  holder_balance?: number;
  is_holder?: boolean;
  is_creator?: boolean;
  performance_bond?: PerformanceBond | null;
}

export interface GovernanceOption {
  label: string;
  vote_weight: number;
}

export interface GovernanceProposal {
  id: string;
  title: string;
  status: "active" | "closed";
  expires_at: string;
  snapshot_ledger?: number;
  user_voting_weight?: number;
  user_has_voted?: boolean;
  winning_option_index?: number;
  winning_option?: string;
  options: GovernanceOption[];
}

export interface GovernanceProposalsResponse {
  proposals: GovernanceProposal[];
}

export interface WhitelistStatus {
  whitelist_enabled: boolean;
  is_approved: boolean;
}

export interface KeySupply {
  circulatingSupply: number;
  supplyCap: number | null;
  remainingMintable: number;
}

function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Reads a server-provided error message, falling back to a generic one. */
async function readErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload = await res.json();
    const message = payload?.message ?? payload?.error;
    return typeof message === "string" && message.length > 0
      ? message
      : fallback;
  } catch {
    return fallback;
  }
}

function normalizeCreatorKeyDetail(input: unknown): CreatorKeyDetail {
  const raw = asRecord(input);
  const bond = recordField(raw, ["performance_bond"]);
  return {
    id: stringField(raw, ["id"]),
    title: stringField(raw, ["title", "name"]),
    creator_name: stringField(raw, ["creator_name", "creatorName", "creator"]),
    description: optionalStringField(raw, ["description"]),
    price: numberField(raw, ["price"]),
    holders_count: numberField(raw, ["holders_count", "holdersCount"]),
    whitelist_enabled: booleanField(raw, [
      "whitelist_enabled",
      "whitelistEnabled",
    ]),
    holder_balance: optionalNumberField(raw, [
      "holder_balance",
      "holderBalance",
    ]),
    is_holder: optionalBooleanField(raw, ["is_holder", "isHolder"]),
    is_creator: optionalBooleanField(raw, ["is_creator", "isCreator"]),
    performance_bond: bond
      ? {
          amount: numberField(bond, ["amount"]),
          state: enumField(
            bond,
            ["state"],
            ["staked", "released", "forfeited"] as const,
            "staked",
          ),
          maturity_milestone: nullableStringField(bond, [
            "maturity_milestone",
          ]),
          release_timestamp: nullableStringField(bond, ["release_timestamp"]),
          forfeiture_reason: nullableStringField(bond, ["forfeiture_reason"]),
        }
      : null,
  };
}

function normalizeProposal(input: unknown): GovernanceProposal {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id"]),
    title: stringField(raw, ["title"]),
    status: enumField(raw, ["status"], ["active", "closed"] as const, "active"),
    expires_at: stringField(raw, ["expires_at", "expiresAt"]),
    snapshot_ledger: optionalNumberField(raw, [
      "snapshot_ledger",
      "snapshotLedger",
    ]),
    user_voting_weight: optionalNumberField(raw, [
      "user_voting_weight",
      "userVotingWeight",
    ]),
    user_has_voted: optionalBooleanField(raw, [
      "user_has_voted",
      "userHasVoted",
    ]),
    winning_option_index: optionalNumberField(raw, [
      "winning_option_index",
      "winningOptionIndex",
    ]),
    winning_option: optionalStringField(raw, [
      "winning_option",
      "winningOption",
    ]),
    options: arrayField(raw, ["options"]).map((optionInput) => {
      const option = asRecord(optionInput);
      return {
        label: stringField(option, ["label", "title", "name"]),
        vote_weight: numberField(option, [
          "vote_weight",
          "voteWeight",
          "votes",
        ]),
      };
    }),
  };
}

function normalizeWhitelistStatus(input: unknown): WhitelistStatus {
  const raw = asRecord(input);
  return {
    whitelist_enabled: booleanField(raw, [
      "whitelist_enabled",
      "whitelistEnabled",
    ]),
    is_approved: booleanField(raw, ["is_approved", "isApproved"]),
  };
}

function normalizeKeySupply(input: unknown): KeySupply {
  const raw = asRecord(input);
  const circulatingSupply = numberField(raw, [
    "circulatingSupply",
    "circulating_supply",
    "circulating",
  ]);
  const supplyCap = nullableNumberField(raw, ["supplyCap", "supply_cap"]);
  const remainingMintable =
    nullableNumberField(raw, ["remainingMintable", "remaining_mintable"]) ??
    (supplyCap === null ? 0 : Math.max(supplyCap - circulatingSupply, 0));

  return {
    circulatingSupply,
    supplyCap,
    remainingMintable,
  };
}

export async function fetchCreatorKeyDetail(
  keyId: string,
  token?: string,
): Promise<CreatorKeyDetail> {
  const res = await fetch(`${API_BASE}/keys/${keyId}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch key detail");
  return normalizeCreatorKeyDetail(await res.json());
}

export async function fetchKeyProposals(
  keyId: string,
  status: "active" | "closed",
  token?: string,
): Promise<GovernanceProposalsResponse> {
  const params = new URLSearchParams({ status });
  const res = await fetch(`${API_BASE}/keys/${keyId}/proposals?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch governance proposals");
  const payload = await res.json();
  const proposals = Array.isArray(payload)
    ? payload
    : (payload.proposals ?? []);
  return { proposals: proposals.map(normalizeProposal) };
}

export async function fetchKeyWhitelistStatus(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<WhitelistStatus> {
  const params = new URLSearchParams({ wallet: walletAddress });
  const res = await fetch(`${API_BASE}/keys/${keyId}/whitelist?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch whitelist status");
  return normalizeWhitelistStatus(await res.json());
}

export async function fetchKeySupply(
  keyId: string,
  token?: string,
): Promise<KeySupply> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/supply`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch key supply");
  return normalizeKeySupply(await res.json());
}

export async function buyCreatorKey(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/buy`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Failed to buy key");
  return res.json();
}

export async function castGovernanceVote(
  keyId: string,
  proposalId: string,
  optionIndex: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/keys/${keyId}/proposals/${proposalId}/votes`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({ optionIndex, wallet: walletAddress }),
    },
  );
  if (!res.ok) throw new Error("Failed to cast vote");
  return res.json();
}

export interface BurnKeyResult {
  success: boolean;
  circulatingSupply: number | null;
}

export async function burnCreatorKey(
  keyId: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<BurnKeyResult> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/burn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ quantity, wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Failed to burn key");

  const payload = await res.json();
  const circulatingSupply =
    payload?.circulatingSupply ??
    payload?.circulating_supply ??
    payload?.supply?.circulatingSupply ??
    payload?.supply?.circulating_supply ??
    null;

  return {
    success: payload?.success ?? true,
    circulatingSupply:
      typeof circulatingSupply === "number" ? circulatingSupply : null,
  };
}

export interface CreateProposalInput {
  title: string;
  options: string[];
  durationDays: number;
}

export async function createGovernanceProposal(
  keyId: string,
  input: CreateProposalInput,
  walletAddress: string,
  token?: string,
): Promise<GovernanceProposal> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/proposals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({
      title: input.title,
      options: input.options,
      durationDays: input.durationDays,
      wallet: walletAddress,
    }),
  });
  if (!res.ok) throw new Error("Failed to create proposal");
  return normalizeProposal(await res.json());
}

export async function transferCreatorKey(
  keyId: string,
  recipient: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/transfer`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ recipient, quantity, wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Failed to transfer key");
  return res.json();
}

export interface VestingSchedule {
  keyId: string;
  keyTitle?: string;
  totalKeys: number;
  vestedAmount: number;
  claimedAmount?: number;
  claimableAmount: number;
  startDate?: string | null;
  endDate?: string | null;
  vestingEndsAt?: string | null;
}

function normalizeVestingSchedule(
  input: unknown,
  keyId: string,
): VestingSchedule {
  const raw = asRecord(input);
  const endDate = nullableStringField(raw, ["endDate", "end_date"]);
  return {
    keyId: stringField(raw, ["keyId", "key_id"], keyId),
    keyTitle: optionalStringField(raw, ["keyTitle", "key_title"]),
    totalKeys: numberField(raw, ["totalKeys", "total_keys"]),
    vestedAmount: numberField(raw, ["vestedAmount", "vested_amount"]),
    claimedAmount: numberField(raw, ["claimedAmount", "claimed_amount"]),
    claimableAmount: numberField(raw, ["claimableAmount", "claimable_amount"]),
    startDate: nullableStringField(raw, ["startDate", "start_date"]),
    endDate,
    vestingEndsAt:
      nullableStringField(raw, ["vestingEndsAt", "vesting_ends_at"]) ?? endDate,
  };
}

export async function fetchVestingSchedule(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<VestingSchedule | null> {
  const res = await fetch(
    `${API_BASE}/vesting/${keyId}/${encodeURIComponent(walletAddress)}`,
    { headers: authHeaders(token) },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch vesting schedule");
  const payload = await res.json();
  if (!payload) return null;
  return normalizeVestingSchedule(payload, keyId);
}

export async function claimVestedKeys(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/vesting/${keyId}/${encodeURIComponent(walletAddress)}/claim`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({ wallet: walletAddress }),
    },
  );
  if (!res.ok) throw new Error("Failed to claim vested keys");
  return res.json();
}

export interface AuditLogEntry {
  id: string;
  actorWallet: string;
  actionType: string;
  targetId: string;
  createdAt: string;
  payload?: Record<string, unknown>;
}

export interface AuditLogResponse {
  entries: AuditLogEntry[];
  has_more: boolean;
  next_cursor: string | null;
}

function normalizeAuditLogEntry(input: unknown): AuditLogEntry {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id"]),
    actorWallet: stringField(raw, ["actorWallet", "actor_wallet"]),
    actionType: stringField(raw, ["actionType", "action_type"]),
    targetId: stringField(raw, ["targetId", "target_id"]),
    createdAt: stringField(raw, ["createdAt", "created_at"]),
    payload: recordField(raw, ["payload"]) ?? raw,
  };
}

export async function fetchAuditLog(
  cursor?: string,
  actionType?: string,
  token?: string,
): Promise<AuditLogResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (actionType) params.set("actionType", actionType);

  const res = await fetch(`${API_BASE}/admin/audit-log?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch audit log");
  const payload = await res.json();
  const entries = Array.isArray(payload) ? payload : (payload.entries ?? []);

  return {
    entries: entries.map(normalizeAuditLogEntry),
    has_more: payload.has_more ?? false,
    next_cursor: payload.next_cursor ?? null,
  };
}

export interface ApiConflictError extends Error {
  isConflict: true;
}

export function isApiConflictError(error: unknown): error is ApiConflictError {
  return (
    error instanceof Error &&
    (error as Partial<ApiConflictError>).isConflict === true
  );
}

function conflictError(message: string): ApiConflictError {
  const error = new Error(message) as ApiConflictError;
  error.name = "ApiConflictError";
  error.isConflict = true;
  return error;
}

export async function updateKeySupplyCap(
  keyId: string,
  supplyCap: number,
  token?: string,
): Promise<KeySupply> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/supply`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ supplyCap }),
  });

  if (res.status === 409) {
    throw conflictError(
      await readErrorMessage(
        res,
        "Supply cap conflicts with the current circulating supply",
      ),
    );
  }
  if (!res.ok) throw new Error("Failed to update supply cap");

  return normalizeKeySupply(await res.json());
}

export interface MonthlyRevenue {
  month: string;
  royaltyEarned: number;
}

export interface CreatorRevenue {
  totalRoyaltyEarned: number;
  buyRoyaltyEarned: number;
  sellRoyaltyEarned: number;
  tradeCount: number;
  monthlyBreakdown: MonthlyRevenue[];
}

function normalizeMonthlyRevenue(input: unknown): MonthlyRevenue {
  const raw = asRecord(input);
  return {
    month: stringField(raw, ["month", "period"]),
    royaltyEarned: numberField(raw, ["royaltyEarned", "royalty_earned"]),
  };
}

function normalizeCreatorRevenue(input: unknown): CreatorRevenue {
  const raw = asRecord(input);
  return {
    totalRoyaltyEarned: numberField(raw, [
      "totalRoyaltyEarned",
      "total_royalty_earned",
    ]),
    buyRoyaltyEarned: numberField(raw, [
      "buyRoyaltyEarned",
      "buy_royalty_earned",
    ]),
    sellRoyaltyEarned: numberField(raw, [
      "sellRoyaltyEarned",
      "sell_royalty_earned",
    ]),
    tradeCount: numberField(raw, ["tradeCount", "trade_count"]),
    monthlyBreakdown: arrayField(raw, [
      "monthlyBreakdown",
      "monthly_breakdown",
      "monthly",
    ]).map(normalizeMonthlyRevenue),
  };
}

export async function fetchCreatorRevenue(
  keyId: string,
  token?: string,
): Promise<CreatorRevenue> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/revenue`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch creator revenue");
  return normalizeCreatorRevenue(await res.json());
}

export type TimelockProposalStatus = "pending" | "executed" | "cancelled";

export interface TimelockProposal {
  id: string;
  changeType: string;
  payload: Record<string, unknown>;
  proposedAt: string;
  executionNotBefore: string;
  status: TimelockProposalStatus;
  executedAt: string | null;
}

export interface TimelockProposalsResponse {
  proposals: TimelockProposal[];
}

const TIMELOCK_PROPOSAL_STATUSES: TimelockProposalStatus[] = [
  "pending",
  "executed",
  "cancelled",
];

function normalizeTimelockProposal(input: unknown): TimelockProposal {
  const raw = asRecord(input);
  const executedAt = nullableStringField(raw, ["executedAt", "executed_at"]);
  return {
    id: stringField(raw, ["id"]),
    changeType: stringField(raw, ["changeType", "change_type"]),
    payload: recordField(raw, ["payload"]) ?? {},
    proposedAt: stringField(raw, ["proposedAt", "proposed_at"]),
    executionNotBefore: stringField(raw, [
      "executionNotBefore",
      "execution_not_before",
    ]),
    status: enumField(
      raw,
      ["status"],
      TIMELOCK_PROPOSAL_STATUSES,
      executedAt ? "executed" : "pending",
    ),
    executedAt,
  };
}

export async function fetchTimelockProposals(
  token?: string,
): Promise<TimelockProposalsResponse> {
  const res = await fetch(`${API_BASE}/admin/timelock/proposals`, {
    headers: authHeaders(token),
  });
  if (res.status === 403) throw new ApiForbiddenError("Not a signer");
  if (!res.ok) throw new Error("Failed to fetch timelock proposals");
  const payload = await res.json();
  const proposals = Array.isArray(payload)
    ? payload
    : (payload.proposals ?? []);
  return { proposals: proposals.map(normalizeTimelockProposal) };
}

export async function executeTimelockProposal(
  proposalId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/admin/timelock/proposals/${proposalId}/execute`,
    {
      method: "POST",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) throw new Error("Failed to execute timelock proposal");
  return res.json();
}

export async function cancelTimelockProposal(
  proposalId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/admin/timelock/proposals/${proposalId}/cancel`,
    {
      method: "POST",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) throw new Error("Failed to cancel timelock proposal");
  return res.json();
}

export interface DividendDistributionResult {
  totalDistributed: number;
  perKeyAmount: number;
  holderCount: number;
}

function normalizeDividendResult(
  input: unknown,
  fallbackAmount: number,
): DividendDistributionResult {
  const raw = asRecord(input);
  return {
    totalDistributed: numberField(
      raw,
      ["totalDistributed", "total_distributed"],
      fallbackAmount,
    ),
    perKeyAmount: numberField(raw, ["perKeyAmount", "per_key_amount"]),
    holderCount: numberField(raw, ["holderCount", "holder_count"]),
  };
}

export async function distributeDividend(
  keyId: string,
  amount: number,
  walletAddress: string,
  token?: string,
): Promise<DividendDistributionResult> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/distribute-dividend`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ amount, wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Dividend distribution failed");
  return normalizeDividendResult(await res.json(), amount);
}

export type WalletActivityType =
  | "buy"
  | "sell"
  | "transfer"
  | "burn"
  | "dividend"
  | "reinvestment";

export interface WalletActivityEvent {
  id: string;
  type: WalletActivityType;
  keyId?: string;
  keyName: string;
  amount: number;
  createdAt: string;
  counterparty?: string;
  direction?: "in" | "out";
}

export interface WalletActivityResponse {
  events: WalletActivityEvent[];
  has_more: boolean;
  next_cursor: string | null;
}

const WALLET_ACTIVITY_TYPES: WalletActivityType[] = [
  "buy",
  "sell",
  "transfer",
  "burn",
  "dividend",
  "reinvestment",
];

function normalizeActivityType(input: unknown): WalletActivityType {
  const value = stringFrom(input).toLowerCase();
  return WALLET_ACTIVITY_TYPES.find((option) => option === value) ?? "transfer";
}

function normalizeWalletActivityEvent(input: unknown): WalletActivityEvent {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id", "event_id", "eventId"]),
    type: normalizeActivityType(
      firstDefined(raw, ["type", "event_type", "eventType"]),
    ),
    keyId: optionalStringField(raw, ["keyId", "key_id"]),
    keyName: stringField(
      raw,
      ["keyName", "key_name", "key_title", "keyTitle"],
      "Key",
    ),
    amount: numberField(raw, ["amount", "quantity"]),
    createdAt: stringField(raw, ["createdAt", "created_at", "timestamp"]),
    counterparty: optionalStringField(raw, ["counterparty", "counter_party"]),
    direction: (() => {
      const direction = firstDefined(raw, ["direction"]);
      return direction === "in" || direction === "out" ? direction : undefined;
    })(),
  };
}

export async function fetchWalletActivity(
  address: string,
  cursor?: string,
  token?: string,
): Promise<WalletActivityResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(
    `${API_BASE}/wallets/${encodeURIComponent(address)}/activity?${params}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch wallet activity");

  const payload = await res.json();
  const events = Array.isArray(payload)
    ? payload
    : (payload.events ?? payload.activity ?? []);

  return {
    events: events.map(normalizeWalletActivityEvent),
    has_more: payload.has_more ?? payload.hasMore ?? false,
    next_cursor: payload.next_cursor ?? payload.nextCursor ?? null,
  };
}

/* ─── Wallet transaction history (issue #294) ───────────────────────────── */

export const PLATFORM_TRANSACTION_TYPES = [
  "invest",
  "claim",
  "list",
  "cancel",
  "settle",
] as const;

export type PlatformTransactionType =
  (typeof PLATFORM_TRANSACTION_TYPES)[number];

export type PlatformTransactionStatus = "success" | "pending" | "failed";

export const TRANSACTION_AUDIT_STAGES = [
  "initiated", "signed", "submitted", "confirmed", "settled",
] as const;

export type TransactionAuditStage = (typeof TRANSACTION_AUDIT_STAGES)[number];

export interface TransactionAuditEvent {
  timestamp: string;
  hash?: string;
  eventName?: string;
}

export interface PlatformTransaction {
  id: string;
  type: PlatformTransactionType;
  amount: number;
  currency: string;
  status: PlatformTransactionStatus;
  createdAt: string;
  /** On-chain hash; absent while a transaction has not been submitted. */
  txHash: string | null;
  invoiceId?: string;
  invoiceTitle?: string;
  audit?: Partial<Record<TransactionAuditStage, TransactionAuditEvent>>;
  diagnosticId?: string;
}

export interface PlatformTransactionsResponse {
  transactions: PlatformTransaction[];
  has_more: boolean;
  next_cursor: string | null;
}

/** Maps the backend's spellings onto the five labels the page shows. */
const TRANSACTION_TYPE_ALIASES: Record<string, PlatformTransactionType> = {
  invest: "invest",
  investment: "invest",
  buy: "invest",
  claim: "claim",
  claim_returns: "claim",
  list: "list",
  listing: "list",
  list_fraction: "list",
  cancel: "cancel",
  cancel_listing: "cancel",
  settle: "settle",
  settlement: "settle",
};

function normalizeTransactionStatus(raw: unknown): PlatformTransactionStatus {
  const value = String(raw ?? "").toLowerCase();
  if (["failed", "error", "reverted"].includes(value)) return "failed";
  if (["pending", "submitted", "processing"].includes(value)) return "pending";
  return "success";
}

function normalizeTransactionAudit(input: unknown): PlatformTransaction["audit"] {
  if (!isRecord(input)) return undefined;
  const audit: NonNullable<PlatformTransaction["audit"]> = {};
  for (const stage of TRANSACTION_AUDIT_STAGES) {
    const event = input[stage];
    if (!isRecord(event)) continue;
    const { timestamp, hash, event_name: eventName } = event;
    if (typeof timestamp !== "string" || !/(Z|[+-]\d{2}:\d{2})$/i.test(timestamp)
      || !Number.isFinite(Date.parse(timestamp))) continue;
    audit[stage] = {
      timestamp,
      hash: typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash) ? hash : undefined,
      eventName: typeof eventName === "string" && /^[a-z0-9_]{1,64}$/i.test(eventName)
        ? eventName : undefined,
    };
  }
  return Object.keys(audit).length ? audit : undefined;
}

function normalizePlatformTransaction(
  input: unknown,
): PlatformTransaction | null {
  const raw = asRecord(input);
  const rawType = stringField(raw, ["type", "tx_type", "event_type"])
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const type = TRANSACTION_TYPE_ALIASES[rawType];
  if (!type) return null;
  const diagnosticId = raw.diagnostic_id;
  return {
    id: stringField(raw, ["id", "tx_hash", "hash"]),
    type,
    amount: numberField(raw, ["amount"]),
    currency: stringField(raw, ["currency", "asset"], "XLM"),
    status: normalizeTransactionStatus(raw.status),
    createdAt: stringField(raw, ["created_at", "createdAt", "timestamp"]),
    txHash: nullableStringField(raw, ["tx_hash", "txHash", "hash"]),
    invoiceId: optionalStringField(raw, ["invoice_id", "invoiceId"]),
    invoiceTitle: optionalStringField(raw, ["invoice_title", "invoiceTitle"]),
    audit: normalizeTransactionAudit(raw.audit),
    diagnosticId:
      typeof diagnosticId === "string" &&
      /^diag_[a-z0-9_-]{1,64}$/i.test(diagnosticId)
        ? diagnosticId
        : undefined,
  };
}

/**
 * One page of the connected wallet's platform transactions, newest first.
 * Types outside the five the page understands are dropped.
 */
export async function fetchWalletTransactions(
  address: string,
  options: { cursor?: string; type?: PlatformTransactionType } = {},
  token?: string,
): Promise<PlatformTransactionsResponse> {
  const params = new URLSearchParams();
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.type) params.set("type", options.type);

  const res = await fetch(
    `${API_BASE}/wallets/${encodeURIComponent(address)}/transactions?${params}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch transactions");

  const payload = await res.json();
  const rows = Array.isArray(payload)
    ? payload
    : (payload.transactions ?? payload.events ?? []);

  return {
    transactions: rows
      .map(normalizePlatformTransaction)
      .filter(
        (t: PlatformTransaction | null): t is PlatformTransaction => t !== null,
      ),
    has_more: payload.has_more ?? payload.hasMore ?? false,
    next_cursor: payload.next_cursor ?? payload.nextCursor ?? null,
  };
}

export interface WhitelistEntry {
  address: string;
  addedAt?: string;
}

export interface WhitelistResponse {
  entries: WhitelistEntry[];
  whitelist_enabled: boolean;
  has_more: boolean;
  next_cursor: string | null;
}

function normalizeWhitelistEntry(input: unknown): WhitelistEntry {
  if (typeof input === "string") return { address: input };
  const raw = asRecord(input);
  return {
    address: stringField(raw, ["address", "wallet"]),
    addedAt: optionalStringField(raw, ["addedAt", "added_at"]),
  };
}

export async function fetchKeyWhitelist(
  keyId: string,
  cursor?: string,
  token?: string,
): Promise<WhitelistResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch whitelist");

  const payload = await res.json();
  const entries = Array.isArray(payload)
    ? payload
    : (payload.entries ?? payload.addresses ?? []);

  return {
    entries: entries.map(normalizeWhitelistEntry),
    whitelist_enabled:
      payload.whitelist_enabled ?? payload.whitelistEnabled ?? false,
    has_more: payload.has_more ?? payload.hasMore ?? false,
    next_cursor: payload.next_cursor ?? payload.nextCursor ?? null,
  };
}

export async function addWhitelistAddress(
  keyId: string,
  address: string,
  token?: string,
): Promise<WhitelistEntry> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist/add`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to add address to whitelist");
  return normalizeWhitelistEntry(await res.json());
}

export async function removeWhitelistAddress(
  keyId: string,
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist/remove`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to remove address from whitelist");
  return res.json();
}

export async function updateWhitelistMode(
  keyId: string,
  enabled: boolean,
  token?: string,
): Promise<{ whitelist_enabled: boolean }> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist/mode`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ enabled }),
  });
  if (!res.ok) throw new Error("Failed to update whitelist mode");

  const payload = await res.json();
  return {
    whitelist_enabled:
      payload.whitelist_enabled ?? payload.whitelistEnabled ?? enabled,
  };
}

export type KeyTradingStatus = "active" | "pause_pending" | "paused";

export interface PauseProposal {
  keyId: string;
  proposedBy: string;
  proposedAt: string;
}

export interface AdminKeyControl {
  keyId: string;
  keyTitle: string;
  tradingStatus: KeyTradingStatus;
  pendingProposal: PauseProposal | null;
}

export interface AdminKeyControlsResponse {
  keys: AdminKeyControl[];
}

function normalizePauseProposal(
  input: unknown,
  keyId: string,
): PauseProposal | null {
  if (!isRecord(input)) return null;
  return {
    keyId: stringField(input, ["keyId", "key_id"], keyId),
    proposedBy: stringField(input, ["proposedBy", "proposed_by", "proposer"]),
    proposedAt: stringField(input, ["proposedAt", "proposed_at", "created_at"]),
  };
}

function normalizeAdminKeyControl(input: unknown): AdminKeyControl {
  const raw = asRecord(input);
  const keyId = stringField(raw, ["keyId", "key_id", "id"]);
  const pendingProposal = normalizePauseProposal(
    firstDefined(raw, ["pendingProposal", "pending_proposal", "pause_proposal"]),
    keyId,
  );
  const rawStatus = stringField(raw, [
    "tradingStatus",
    "trading_status",
    "status",
  ]).toLowerCase();

  const tradingStatus: KeyTradingStatus =
    rawStatus === "paused"
      ? "paused"
      : pendingProposal
        ? "pause_pending"
        : "active";

  return {
    keyId,
    keyTitle: stringField(raw, ["keyTitle", "key_title", "title", "name"], keyId),
    tradingStatus,
    pendingProposal,
  };
}

export async function fetchAdminKeyControls(
  token?: string,
): Promise<AdminKeyControlsResponse> {
  const res = await fetch(`${API_BASE}/admin/keys`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch trading controls");

  const payload = await res.json();
  const keys = Array.isArray(payload) ? payload : (payload.keys ?? []);

  return { keys: keys.map(normalizeAdminKeyControl) };
}

export async function proposeKeyPause(
  keyId: string,
  token?: string,
): Promise<AdminKeyControl> {
  const res = await fetch(`${API_BASE}/admin/keys/${keyId}/pause/propose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to propose pause"));
  }
  return normalizeAdminKeyControl(await res.json());
}

export async function approveKeyPause(
  keyId: string,
  token?: string,
): Promise<AdminKeyControl> {
  const res = await fetch(`${API_BASE}/admin/keys/${keyId}/pause/approve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to approve pause"));
  }
  return normalizeAdminKeyControl(await res.json());
}

/** Subscription status for key-gated content */
export interface SubscriptionStatus {
  isSubscribed: boolean;
  keyBalance: number;
  minimumRequired: number;
  expiryDate?: string | null;
}

/** Fetches subscription status for a wallet against a specific key */
export async function fetchSubscriptionStatus(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<SubscriptionStatus> {
  const params = new URLSearchParams({
    wallet: walletAddress,
  });

  const res = await fetch(`${API_BASE}/keys/${keyId}/subscription?${params}`, {
    headers: authHeaders(token),
  });

  if (!res.ok) throw new Error("Failed to fetch subscription status");

  const payload = await res.json();
  return {
    isSubscribed: payload.isSubscribed ?? payload.is_subscribed ?? false,
    keyBalance: payload.keyBalance ?? payload.key_balance ?? 0,
    minimumRequired: payload.minimumRequired ?? payload.minimum_required ?? 1,
    expiryDate: payload.expiryDate ?? payload.expiry_date ?? null,
  };
}

/* ─── Secondary market listings (#463) ──────────────────────────────────── */

export const RESALE_INVOICE_TYPES: readonly string[] = [
  "trade_receivable",
  "supply_chain",
  "promissory_note",
  "equipment_lease",
  "service_contract",
];

export interface ResaleListing {
  id: string;
  invoice_id: string;
  invoice_title: string;
  invoice_type: string;
  quantity: number;
  remaining_quantity: number;
  /** Price per fraction, in XLM. */
  ask_price: number;
  /** Value of one fraction at maturity, in XLM. */
  maturity_value: number;
  maturity_date: string;
  /** Yield the invoice was issued at, shown beside the implied yield for comparison. */
  original_yield_percentage?: number | null;
  seller: string | null;
  status: "active" | "sold" | "cancelled";
  /** When the listing was created; present on newer responses. */
  listed_at?: string;
}

/* ─── Fee schedule (#440) ───────────────────────────────────────────────── */

export type FeeType =
  | "investment_fee"
  | "secondary_market_fee"
  | "settlement_fee"
  | "early_exit_penalty";

export interface FeeScheduleItem {
  fee_type: FeeType;
  label: string;
  rate_percentage: number;
  when_applies: string;
  applies_to: "investor" | "issuer" | "both";
  /** Optional explanatory copy shown on the fee schedule page. */
  description?: string;
  updated_at?: string;
}

export interface FeeScheduleResponse {
  fees: FeeScheduleItem[];
  last_updated: string;
}

export interface IndustryBenchmark {
  platform: string;
  investment_fee: number;
  secondary_market_fee: number;
  settlement_fee: number;
  early_exit_penalty: number;
  source: string;
  source_url?: string;
}

/**
 * Competitor fee benchmarks for the fees page comparison table. Left empty
 * until each row is backed by a cited source; never fill it with guessed rates.
 */
export const INDUSTRY_BENCHMARKS: IndustryBenchmark[] = [];

export interface FeeChangeInput {
  fee_type: FeeType;
  rate_percentage: number;
}

export interface FeeChangeLogEntry {
  id: string;
  actor: string;
  fee_type: FeeType;
  old_rate_percentage: number;
  new_rate_percentage: number;
  changed_at: string;
}

/** Raised when the server rejects an admin-only call with 403. */
export class ApiForbiddenError extends Error {
  readonly status: number;

  constructor(message = "Admin access required") {
    super(message);
    this.name = "ApiForbiddenError";
    this.status = 403;
  }
}

export async function fetchFeeSchedule(): Promise<FeeScheduleResponse> {
  const res = await fetch(`${API_BASE}/fees`);
  if (!res.ok) throw new Error("Failed to fetch fee schedule");
  return res.json();
}

export async function updateFeeSchedule(
  changes: FeeChangeInput[],
  token?: string,
): Promise<FeeScheduleResponse> {
  const res = await fetch(`${API_BASE}/admin/fees`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ changes }),
  });
  if (res.status === 403) throw new ApiForbiddenError();
  if (!res.ok)
    throw new Error(
      await readErrorMessage(res, "Failed to update fee schedule"),
    );
  return res.json();
}

export async function fetchFeeChangeHistory(
  token?: string,
): Promise<FeeChangeLogEntry[]> {
  const res = await fetch(`${API_BASE}/admin/fees/history`, {
    headers: authHeaders(token),
  });
  if (res.status === 403) throw new ApiForbiddenError();
  if (!res.ok) throw new Error("Failed to fetch fee change history");
  return res.json();
}

/**
 * Fetches public fee history showing the last 5 rate changes.
 * This is the public endpoint that doesn't require admin authentication (#466).
 */
export async function fetchPublicFeeHistory(): Promise<FeeChangeLogEntry[]> {
  const res = await fetch(`${API_BASE}/fees/history`);
  if (!res.ok) throw new Error("Failed to fetch fee history");
  return res.json();
}

/* ─── Invoice risk, benchmarks, reports, and contract registry ─────────── */

export type InvoiceRiskType =
  | "funding_risk"
  | "late_payment"
  | "default_proximity";
export type InvoiceRiskSeverity = "low" | "medium" | "high";

export interface InvoiceRiskStatus {
  active: boolean;
  risk_type: InvoiceRiskType | null;
  severity: InvoiceRiskSeverity | null;
  recommended_action: string | null;
  resolved_at?: string | null;
}

export async function fetchInvoiceRiskStatus(
  invoiceId: string,
): Promise<InvoiceRiskStatus> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/risk-status`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice risk status");
  return res.json();
}

export interface InvoiceBenchmark {
  sector: string;
  invoice_yield: number;
  sector_avg_yield: number;
  invoice_avg_settlement_days: number | null;
  sector_avg_settlement_days: number;
  issuer_default_rate: number;
  sector_default_rate: number;
}

export async function fetchInvoiceBenchmark(
  invoiceId: string,
): Promise<InvoiceBenchmark> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/benchmark`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice benchmark");
  return res.json();
}

/* ─── Invoice NAV / fair value (issue #546) ─────────────────────────────── */

/**
 * The computed fair value of one fraction of an invoice, with the price it is
 * measured against (#546).
 */
export interface InvoiceNav {
  invoice_id: string;
  /** Fair value of one fraction in XLM; null when the API cannot compute one. */
  nav_per_fraction: number | null;
  /** Price of one fraction in XLM; null when the invoice has no market price. */
  current_price: number | null;
  /** When the NAV was computed; null when the API does not report it. */
  computed_at: string | null;
}

/**
 * Fetches the NAV for one invoice (#546).
 *
 * A 404 means the invoice has no NAV to show, which is not an error: it
 * returns `null` so the chip and the invest panel simply stay hidden instead
 * of surfacing a failure for every unpriced invoice.
 */
export async function fetchInvoiceNav(
  invoiceId: string,
): Promise<InvoiceNav | null> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/nav`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch invoice NAV");
  return normalizeInvoiceNav(await res.json(), invoiceId);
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

export async function fetchContractRegistry(
  token?: string,
): Promise<ContractRegistryResponse> {
  const res = await fetch(`${API_BASE}/admin/contracts`, {
    headers: authHeaders(token),
  });
  if (res.status === 403) throw new ApiForbiddenError();
  if (!res.ok) throw new Error("Failed to fetch contract registry");
  return res.json();
}

/* ─── Investor account settings (#444) ──────────────────────────────────── */

export interface AccountProfile {
  display_name: string;
  avatar_url: string | null;
  preferred_currency: "XLM" | "USD";
  timezone: string;
}

export interface AccountSession {
  id: string;
  device: string;
  ip_address: string | null;
  last_active_at: string;
  is_current: boolean;
}

export interface TwoFactorSetup {
  secret: string;
  otpauth_url: string;
}

async function readAccountError(
  res: Response,
  fallback: string,
): Promise<never> {
  if (res.status === 403) throw new ApiForbiddenError("Not allowed");
  throw new Error(await readErrorMessage(res, fallback));
}

export async function fetchAccountProfile(
  token?: string,
): Promise<AccountProfile> {
  const res = await fetch(`${API_BASE}/users/me`, {
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to load profile");
  return res.json();
}

export async function updateAccountProfile(
  patch: Partial<AccountProfile>,
  token?: string,
): Promise<AccountProfile> {
  const res = await fetch(`${API_BASE}/users/me`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify(patch),
  });
  if (!res.ok) return readAccountError(res, "Failed to save profile");
  return res.json();
}

export async function fetchAccountSessions(
  token?: string,
): Promise<AccountSession[]> {
  const res = await fetch(`${API_BASE}/users/me/sessions`, {
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to load sessions");
  return res.json();
}

export async function revokeAccountSession(
  sessionId: string,
  token?: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/users/me/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "DELETE",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) return readAccountError(res, "Failed to revoke session");
}

export async function startTwoFactorSetup(
  token?: string,
): Promise<TwoFactorSetup> {
  const res = await fetch(`${API_BASE}/users/me/2fa/setup`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to start two-factor setup");
  return res.json();
}

export async function confirmTwoFactorSetup(
  code: string,
  token?: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/users/me/2fa/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) return readAccountError(res, "Invalid verification code");
}

/* ─── Privacy settings: data export and account deletion ──────────────── */

export interface DataExportStatus {
  status: "pending" | "ready" | "failed";
  download_url?: string;
  expires_at?: string;
  error_message?: string;
  polling_interval_ms?: number;
}

export interface DeletionRequest {
  grace_period_end: string;
}

export interface DeletionBlockingReason {
  reason: string;
  details?: string;
}

/** 409 from the account-deletion endpoint, with what blocks deletion. */
export class AccountDeletionConflictError extends Error {
  readonly status = 409;
  readonly blocking_reasons: DeletionBlockingReason[];

  constructor(blockingReasons: DeletionBlockingReason[]) {
    super("Cannot delete account");
    this.name = "AccountDeletionConflictError";
    this.blocking_reasons = blockingReasons;
  }
}

/**
 * Narrows a caught `unknown` to the deletion-conflict shape. Structural, so
 * an error rebuilt across a boundary (or a test double) still narrows, but
 * every blocking reason is validated before it reaches the UI.
 */
export function isAccountDeletionConflictError(
  error: unknown,
): error is AccountDeletionConflictError {
  if (error instanceof AccountDeletionConflictError) return true;
  if (!isRecord(error) || error.status !== 409) return false;
  return (
    Array.isArray(error.blocking_reasons) &&
    error.blocking_reasons.every(
      (reason) => isRecord(reason) && typeof reason.reason === "string",
    )
  );
}

function normalizeDeletionBlockingReasons(
  input: unknown,
): DeletionBlockingReason[] {
  return arrayFrom(input).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.reason !== "string") return [];
    const details = optionalStringField(entry, ["details"]);
    return [{ reason: entry.reason, ...(details ? { details } : {}) }];
  });
}

export async function requestDataExport(
  token?: string,
): Promise<DataExportStatus> {
  const res = await fetch(`${API_BASE}/users/me/data-export`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to request data export");
  return res.json();
}

export async function pollDataExportStatus(
  token?: string,
): Promise<DataExportStatus> {
  const res = await fetch(`${API_BASE}/users/me/data-export`, {
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to check export status");
  return res.json();
}

export async function requestAccountDeletion(
  token?: string,
): Promise<DeletionRequest> {
  const res = await fetch(`${API_BASE}/users/me/account-deletion`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (res.status === 409) {
    const data: unknown = await res.json().catch(() => null);
    throw new AccountDeletionConflictError(
      normalizeDeletionBlockingReasons(asRecord(data).blocking_reasons),
    );
  }
  if (!res.ok)
    return readAccountError(res, "Failed to request account deletion");
  return res.json();
}

export async function cancelAccountDeletion(token?: string): Promise<void> {
  const res = await fetch(`${API_BASE}/users/me/account-deletion`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok)
    return readAccountError(res, "Failed to cancel deletion request");
}

// ─── Issuer reputation (#490) ────────────────────────────────────────────

export interface IssuerReputationEvent {
  id: string;
  /** e.g. "settled_on_time", "settled_late", "defaulted". */
  event_type: string;
  date: string;
  score_delta: number;
}

export interface IssuerReputation {
  wallet: string;
  /** Null when the issuer has no settlement history yet. */
  score: number | null;
  history: IssuerReputationEvent[];
}

export async function fetchIssuerReputation(
  wallet: string,
): Promise<IssuerReputation> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(wallet)}/reputation`,
  );
  if (res.status === 404) return { wallet, score: null, history: [] };
  if (!res.ok) throw new Error("Failed to fetch issuer reputation");
  const raw = await res.json();
  return {
    wallet: raw.wallet ?? wallet,
    score: typeof raw.score === "number" ? raw.score : null,
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

// ─── Pending timelock changes (#492) ─────────────────────────────────────

export interface PendingTimelockChange {
  id: string;
  parameter: string;
  current_value: string;
  proposed_value: string;
  /** ISO timestamp at which the change can be executed. */
  eta: string;
}

export async function fetchPendingTimelockChanges(): Promise<
  PendingTimelockChange[]
> {
  const res = await fetch(`${API_BASE}/governance/timelock/pending`);
  if (!res.ok) throw new Error("Failed to fetch pending timelock changes");
  const payload = await res.json();
  const changes = Array.isArray(payload) ? payload : (payload?.changes ?? []);
  return arrayFrom(changes).map((entry) => {
    const change = asRecord(entry);
    return {
      id: stringField(change, ["id"]),
      parameter: stringField(change, ["parameter"]),
      current_value: stringField(
        change,
        ["current_value", "currentValue"],
        "—",
      ),
      proposed_value: stringField(
        change,
        ["proposed_value", "proposedValue"],
        "—",
      ),
      eta: stringField(change, ["eta"]),
    };
  });
}

// ─── Transfer restriction pre-flight (#491) ──────────────────────────────

export type TransferRestrictionType =
  | "kyc_required"
  | "jurisdiction_blocked"
  | "accreditation_required";

export interface TransferRestrictionCheck {
  allowed: boolean;
  restriction: TransferRestrictionType | null;
}

export async function fetchTransferRestriction(
  listingId: string,
): Promise<TransferRestrictionCheck> {
  const res = await fetch(
    `${API_BASE}/secondary-market/listings/${encodeURIComponent(listingId)}/transfer-check`,
  );
  if (!res.ok) throw new Error("Failed to check transfer restrictions");
  const raw = await res.json();
  const restriction = (raw.restriction ??
    null) as TransferRestrictionType | null;
  return { allowed: raw.allowed !== false && !restriction, restriction };
}
/* ─── Auto-invest (#476) ───────────────────────────────────────────────────
 * The rule lives on-chain: writes hit `set_auto_invest_rule`, the kill switch
 * hits `disable_auto_invest`, and the activity list is the `AutoInvestExecuted`
 * event log indexed by the backend. As with the rest of this module the wallet
 * address is an explicit input.
 */

export interface AutoInvestRulePayload {
  sectors: string[];
  min_yield: number;
  max_invoice_age_days: number;
  max_amount_per_invoice: number;
  is_enabled: boolean;
  updated_at?: string;
}

export interface AutoInvestRuleResponse {
  address: string;
  /** `null` before the investor has ever configured a rule. */
  rule: AutoInvestRulePayload | null;
}

export async function fetchAutoInvestRule(
  address: string,
  token?: string,
): Promise<AutoInvestRuleResponse> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/auto-invest/rule?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch auto-invest rule");
  return res.json();
}

export interface SetAutoInvestRuleResult {
  success: boolean;
  /** Soroban transaction hash for the `set_auto_invest_rule` call. */
  tx_hash?: string;
}

export async function setAutoInvestRule(
  address: string,
  rule: AutoInvestRulePayload,
  token?: string,
): Promise<SetAutoInvestRuleResult> {
  const res = await fetch(`${API_BASE}/auto-invest/rule`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, ...rule }),
  });
  if (!res.ok) throw new Error("Failed to save auto-invest rule");
  return res.json();
}

export async function disableAutoInvest(
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/auto-invest/disable`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to disable auto-invest");
  return res.json();
}

/** One `AutoInvestExecuted` event: an invoice the protocol bought on the
 * investor's behalf because it matched their rule. */
export interface AutoInvestExecutedEvent {
  id: string;
  invoice_id: string;
  invoice_title: string;
  amount: number;
  yield_percentage: number;
  sector?: string;
  executed_at: string;
  tx_hash?: string;
}

export async function fetchAutoInvestExecutedEvents(
  address: string,
  limit = 5,
  token?: string,
): Promise<AutoInvestExecutedEvent[]> {
  const params = new URLSearchParams({ address, limit: String(limit) });
  const res = await fetch(
    `${API_BASE}/auto-invest/events?${params.toString()}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch auto-invest activity");
  return res.json();
}

/* ─── Auto-invest rules list (#823) ─────────────────────────────────────────
 * Saved per-wallet rules managed from AutoInvestRulesPage: list, create,
 * update, pause/resume, and delete.
 */

export interface SavedAutoInvestRule {
  id: string;
  name: string;
  category: string;
  minYield: number;
  maxFaceValue: number;
  riskTier: string;
  maxPerInvoice: number;
  isEnabled: boolean;
  createdAt: string;
}

export type SavedAutoInvestRuleInput = Omit<SavedAutoInvestRule, "id" | "createdAt">;

export async function fetchAutoInvestRules(
  wallet: string,
  token?: string,
): Promise<SavedAutoInvestRule[]> {
  const params = new URLSearchParams({ address: wallet });
  const res = await fetch(`${API_BASE}/auto-invest/rules?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch auto-invest rules");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.rules ?? []);
}

export async function createAutoInvestRule(
  wallet: string,
  rule: SavedAutoInvestRuleInput,
  token?: string,
): Promise<SavedAutoInvestRule> {
  const res = await fetch(`${API_BASE}/auto-invest/rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address: wallet, ...rule }),
  });
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to create auto-invest rule");
    throw new Error(msg);
  }
  return res.json();
}

export async function updateAutoInvestRule(
  wallet: string,
  id: string,
  rule: SavedAutoInvestRuleInput,
  token?: string,
): Promise<SavedAutoInvestRule> {
  const res = await fetch(
    `${API_BASE}/auto-invest/rules/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ address: wallet, ...rule }),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to update auto-invest rule");
    throw new Error(msg);
  }
  return res.json();
}

export async function setAutoInvestRuleEnabled(
  wallet: string,
  id: string,
  isEnabled: boolean,
  token?: string,
): Promise<SavedAutoInvestRule> {
  const res = await fetch(
    `${API_BASE}/auto-invest/rules/${encodeURIComponent(id)}/enabled`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ address: wallet, is_enabled: isEnabled }),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(
      res,
      "Failed to update auto-invest rule status",
    );
    throw new Error(msg);
  }
  return res.json();
}

export async function deleteAutoInvestRule(
  wallet: string,
  id: string,
  token?: string,
): Promise<void> {
  const params = new URLSearchParams({ address: wallet });
  const res = await fetch(
    `${API_BASE}/auto-invest/rules/${encodeURIComponent(id)}?${params.toString()}`,
    {
      method: "DELETE",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to delete auto-invest rule");
    throw new Error(msg);
  }
}

/* ─── Invoice auto-rollover (#545) ─────────────────────────────────────────
 * At maturity, a funded position is reinvested into an invoice that matches
 * the rollover criteria. Saving submits `set_rollover_config`, the kill switch
 * submits `disable_rollover`, and the activity list is the `RolloverExecuted`
 * event log indexed by the backend.
 */

export interface RolloverConfigPayload {
  sector: string;
  min_yield: number;
  max_invoice_age: number;
  max_amount: number;
  is_enabled: boolean;
  updated_at?: string;
}

export interface RolloverConfigResponse {
  address: string;
  /** `null` before the investor has ever configured a rollover. */
  config: RolloverConfigPayload | null;
}

export async function fetchRolloverConfig(
  address: string,
  token?: string,
): Promise<RolloverConfigResponse> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/rollover/config?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch rollover config");
  return res.json();
}

export async function setRolloverConfig(
  address: string,
  config: RolloverConfigPayload,
  token?: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(`${API_BASE}/rollover/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, method: "set_rollover_config", ...config }),
  });
  if (!res.ok) throw new Error("Failed to save rollover config");
  return res.json();
}

export async function disableRollover(
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/rollover/disable`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, method: "disable_rollover" }),
  });
  if (!res.ok) throw new Error("Failed to disable rollover");
  return res.json();
}

/** One `RolloverExecuted` event: a matured position reinvested automatically. */
export interface RolloverExecutedEvent {
  id: string;
  invoice_id: string;
  invoice_title: string;
  amount: number;
  yield_percentage: number;
  sector?: string;
  executed_at: string;
  tx_hash?: string;
}

export async function fetchRolloverExecutedEvents(
  address: string,
  limit = 5,
  token?: string,
): Promise<RolloverExecutedEvent[]> {
  const params = new URLSearchParams({ address, limit: String(limit) });
  const res = await fetch(`${API_BASE}/rollover/events?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch rollover activity");
  return res.json();
}

// ---------------------------------------------------------------------------
// Issuer announcements (#502)
// ---------------------------------------------------------------------------

export const ANNOUNCEMENT_CATEGORIES = [
  "update",
  "milestone",
  "warning",
  "event",
] as const;

export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export interface InvoiceAnnouncement {
  id: string;
  category: AnnouncementCategory;
  title: string;
  /** ISO timestamp the announcement was posted on-chain. */
  created_at: string;
  /** IPFS hash (CID or ipfs:// URI) of the full announcement body. */
  content_hash: string;
}

export interface InvoiceAnnouncementsResponse {
  announcements: InvoiceAnnouncement[];
  next_cursor?: string | null;
  has_more: boolean;
}

export async function fetchInvoiceAnnouncements(
  invoiceId: string,
  cursor?: string,
  limit = 5,
): Promise<InvoiceAnnouncementsResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/announcements?${params}`,
  );
  if (!res.ok) throw new Error("Failed to fetch announcements");
  return res.json();
}

// ---------------------------------------------------------------------------
// Syndicate co-investment (#507)
// ---------------------------------------------------------------------------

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
// ---------------------------------------------------------------------------

export interface PoolInvoice {
  invoice_id: string;
  name: string;
  sector: string;
  /** Share of the pool, in percent. Weights across a pool sum to 100. */
  weight: number;
  /** Current yield of the underlying invoice, in percent. */
  yield_percentage: number;
}

export interface InvoicePool {
  id: string;
  name: string;
  description?: string;
  tvl: number;
  invoices: PoolInvoice[];
}

export interface InvoicePoolsResponse {
  pools: InvoicePool[];
}

export async function fetchInvoicePools(): Promise<InvoicePoolsResponse> {
  const res = await fetch(`${API_BASE}/pools`);
  if (!res.ok) throw new Error("Failed to fetch pools");
  return res.json();
}

export async function fetchInvoicePool(id: string): Promise<InvoicePool> {
  const res = await fetch(`${API_BASE}/pools/${encodeURIComponent(id)}`);
  if (res.status === 404) throw new ApiNotFoundError("Pool not found");
  if (!res.ok) throw new Error("Failed to fetch pool");
  return res.json();
}

export interface InvestPoolResult {
  success: boolean;
  invested_amount: number;
  tx_hash?: string;
}

/** Submits the `invest_pool` contract call: one transaction, all invoices. */
export async function investInPool(
  poolId: string,
  amount: number,
  wallet: string,
): Promise<InvestPoolResult> {
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/invest`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "invest_pool", amount, wallet }),
    },
  );
  if (!res.ok) throw new Error("Pool investment failed");
  return res.json();
}

export type { PoolRateModel, PoolRateModelParams } from "@/lib/pools";

/** Fetches the dynamic utilization rate model parameters and current point for a pool (#598). */
export async function fetchPoolRateModel(poolId: string): Promise<import("@/lib/pools").PoolRateModel> {
  const res = await fetch(`${API_BASE}/pools/${encodeURIComponent(poolId)}/rate-model`);
  if (res.status === 404) throw new ApiNotFoundError("Pool rate model not found");
  if (!res.ok) throw new Error("Failed to fetch pool rate model");
  const raw = await res.json();
  const base_rate = Number(raw.base_rate ?? raw.baseRate ?? 0);
  const kink_utilization = Number(raw.kink_utilization ?? raw.kinkUtilization ?? raw.kink ?? 80);
  const slope_1 = Number(raw.slope_1 ?? raw.slope1 ?? 0);
  const slope_2 = Number(raw.slope_2 ?? raw.slope2 ?? 0);
  const current_utilization = Number(
    raw.current_utilization ?? raw.currentUtilization ?? raw.utilization ?? 0,
  );
  const { calculatePoolYieldAtUtilization } = await import("@/lib/pools");
  const current_rate =
    raw.current_rate !== undefined || raw.currentRate !== undefined
      ? Number(raw.current_rate ?? raw.currentRate)
      : calculatePoolYieldAtUtilization(current_utilization, {
          base_rate,
          kink_utilization,
          slope_1,
          slope_2,
        });

  return {
    pool_id: String(raw.pool_id ?? raw.poolId ?? poolId),
    base_rate,
    kink_utilization,
    slope_1,
    slope_2,
    current_utilization,
    current_rate,
  };
}

/* ─── Pool subscriptions (#544) ────────────────────────────────────────────
 * A subscription invests a fixed amount into a pool on a schedule. Creating
 * one submits `create_subscription`; cancelling submits `cancel_subscription`.
 */

export type PoolSubscriptionInterval = "daily" | "weekly" | "monthly";

export interface PoolSubscription {
  id: string;
  pool_id: string;
  /** Amount invested on each execution, in XLM. */
  amount: number;
  interval: PoolSubscriptionInterval;
  next_execution_at: string;
  /** Sum of every execution so far, in XLM. */
  total_invested: number;
  is_active: boolean;
}

/** Resolves `null` when the wallet has no subscription to this pool (404). */
export async function fetchPoolSubscription(
  poolId: string,
  wallet: string,
): Promise<PoolSubscription | null> {
  const params = new URLSearchParams({ wallet });
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/subscription?${params.toString()}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch pool subscription");
  return res.json();
}

export interface CreatePoolSubscriptionInput {
  amount: number;
  interval: PoolSubscriptionInterval;
}

export async function createPoolSubscription(
  poolId: string,
  input: CreatePoolSubscriptionInput,
  wallet: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/subscription`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "create_subscription", wallet, ...input }),
    },
  );
  if (!res.ok) throw new Error("Failed to start pool subscription");
  return res.json();
}

export async function cancelPoolSubscription(
  poolId: string,
  wallet: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/subscription`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "cancel_subscription", wallet }),
    },
  );
  if (!res.ok) throw new Error("Failed to cancel pool subscription");
  return res.json();
}

// ---------------------------------------------------------------------------
// Investor loyalty (#509)
// ---------------------------------------------------------------------------

export const LOYALTY_TIERS = ["bronze", "silver", "gold", "platinum"] as const;

export type LoyaltyTierName = (typeof LOYALTY_TIERS)[number];

export interface LoyaltyTierDefinition {
  tier: LoyaltyTierName;
  /** Cumulative investment volume needed to reach this tier. */
  threshold: number;
  /** Fee discount, in percent. */
  fee_discount: number;
  /** Yield boost, in percent. */
  yield_boost: number;
}

export interface InvestorLoyalty {
  tier: LoyaltyTierName;
  cumulative_volume: number;
  tiers: LoyaltyTierDefinition[];
  /** ISO timestamp of the most recent promotion, if any. */
  promoted_at?: string | null;
}

export async function fetchInvestorLoyalty(
  wallet: string,
): Promise<InvestorLoyalty> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/loyalty`,
  );
  if (!res.ok) throw new Error("Failed to fetch loyalty");
  return res.json();
}

export interface LoyaltyLedgerEntryPayload {
  id: string;
  date: string;
  type: "earned" | "redeemed";
  amount: number;
  description: string;
  category: "yield_boost" | "fee_discount" | "volume_bonus" | "cashback";
  status: "cleared" | "pending";
}

export interface LoyaltyLedgerResponse {
  entries: LoyaltyLedgerEntryPayload[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchLoyaltyLedger(
  wallet: string,
  cursor?: string,
  limit = 10,
): Promise<LoyaltyLedgerResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/loyalty/ledger?${params.toString()}`,
  );
  if (!res.ok) throw new Error("Failed to fetch loyalty ledger");
  const json = await res.json();
  return {
    entries: Array.isArray(json) ? json : (json.entries ?? []),
    has_more: Boolean(json?.has_more ?? false),
    next_cursor: json?.next_cursor ?? null,
  };
}

/* ─── Reserve planner (#826) ─────────────────────────────────────────────── */

export interface ReserveObligationRecord {
  id: string;
  invoiceId: string;
  invoiceTitle: string;
  dueDate: string;
  amount: number;
  currency: string;
  status: "pending" | "settled" | "overdue";
}

export interface ScheduledContributionRecord {
  id: string;
  date: string;
  amount: number;
  sourceAccount: string;
  description?: string;
  recurring?: "none" | "weekly" | "monthly";
}

export async function fetchIssuerObligations(
  issuerId: string,
): Promise<ReserveObligationRecord[]> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(issuerId)}/reserve/obligations`,
  );
  if (!res.ok) throw new Error("Failed to fetch issuer obligations");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.obligations ?? []);
}

export async function fetchScheduledContributions(
  issuerId: string,
): Promise<ScheduledContributionRecord[]> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(issuerId)}/reserve/contributions`,
  );
  if (!res.ok) throw new Error("Failed to fetch scheduled contributions");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.contributions ?? []);
}

export async function saveScheduledContribution(
  issuerId: string,
  input: Omit<ScheduledContributionRecord, "id">,
): Promise<ScheduledContributionRecord> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(issuerId)}/reserve/contributions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(
      res,
      "Failed to save scheduled contribution",
    );
    throw new Error(msg);
  }
  return res.json();
}

export async function deleteScheduledContribution(
  issuerId: string,
  id: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(issuerId)}/reserve/contributions/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(
      res,
      "Failed to delete scheduled contribution",
    );
    throw new Error(msg);
  }
}

// ---------------------------------------------------------------------------
// Referral tier (#513)
// ---------------------------------------------------------------------------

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

export interface OrderBookLevel {
  /** Price per fraction, in XLM. */
  price: number;
  /** Fractions open at this price (not cumulative). */
  quantity: number;
}

export interface InvoiceOrderBook {
  /** Open buy orders. */
  bids: OrderBookLevel[];
  /** Open listings. */
  asks: OrderBookLevel[];
  /** Mid-price from the API; derived from best bid and ask when absent. */
  mid_price?: number | null;
}

export async function fetchInvoiceOrderBook(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceOrderBook> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/orderbook`,
    {
      signal,
    },
  );
  if (!res.ok) throw new Error("Failed to fetch order book");
  return res.json();
}

export interface FundingDepthSnapshot {
  levels: Array<{ committed: number; estimatedHours: number | null }>;
  updatedAt: string;
  live: boolean;
}

export async function fetchInvoiceFundingDepth(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<FundingDepthSnapshot | null> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/funding-depth`,
    { signal },
  );
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error("Failed to fetch funding depth");
  return res.json();
}

export interface SellerTaxProfile {
  entityType: string;
  jurisdiction: string;
  residenceCountry: string;
  taxIdLast4: string | null;
  complete: boolean;
  withholdingRate: number | null;
  requiredFields: string[];
  updatedAt: string | null;
}

export async function fetchSellerTaxProfile(signal?: AbortSignal): Promise<SellerTaxProfile | null> {
  const res = await fetch(`${API_BASE}/seller/tax-profile`, { signal });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error("Failed to load seller tax profile");
  return res.json();
}

export async function saveSellerTaxProfile(input: {
  entityType: string; taxId: string; jurisdiction: string; residenceCountry: string;
}): Promise<SellerTaxProfile> {
  const res = await fetch(`${API_BASE}/seller/tax-profile`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to save seller tax profile");
  return res.json();
}

export interface KeyReinvestmentSettings { enabled: boolean; defaultEnabled: boolean; }
export interface ReinvestmentPreview { expectedKeys: number; estimatedFee: number; distributionAmount: number; }

export async function fetchKeyReinvestmentSettings(keyId: string, token?: string): Promise<KeyReinvestmentSettings> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment`, { headers: authHeaders(token) });
  if (!res.ok) throw new Error("Failed to load reinvestment settings");
  return res.json();
}

export async function saveKeyReinvestmentSettings(keyId: string, input: KeyReinvestmentSettings, token?: string): Promise<KeyReinvestmentSettings> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment`, {
    method: "PUT", headers: { "Content-Type": "application/json", ...authHeaders(token) }, body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to save reinvestment settings");
  return res.json();
}

export async function previewDividendReinvestment(keyId: string, amount: number, token?: string): Promise<ReinvestmentPreview> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment/preview`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders(token) }, body: JSON.stringify({ amount }),
  });
  if (!res.ok) throw new Error("Could not preview dividend reinvestment");
  return res.json();
}

export async function confirmDividendReinvestment(keyId: string, amount: number, token?: string): Promise<{ success: boolean; availableAmount: number }> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment/confirm`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders(token) }, body: JSON.stringify({ amount }),
  });
  if (!res.ok) throw new Error("Reinvestment failed; the dividend remains available as cash");
  return res.json();
}

/* ─── Restored exports lost in the 88e43dc merge ─────────────────────────── */

export interface AccreditationStatus {
  wallet: string;
  tier: AccreditationTier;
  /** Minimum face value (XLM) that requires accreditation. */
  high_value_threshold: number;
  /** When the current accreditation lapses; absent before the backend reports it (#543). */
  expires_at?: string | null;
}

export type AccreditationTier = "unaccredited" | "accredited" | "qualified";

export type AdminUserRole = "user" | "seller" | "admin";

export interface AdminUserRow {
  wallet: string;
  role: AdminUserRole;
  suspended: boolean;
  joined_at: string;
}

export interface AdminUserRowExtended extends AdminUserRow {
  email: string;
  kyc_status: KycStatus;
  kyc_submitted_at?: string;
  accreditation_tier: "unaccredited" | "accredited" | "qualified";
  flagged: boolean;
  flag_reason?: string;
}

export async function buyFraction(
  input: BuyFractionInput,
  token?: string,
): Promise<BuyFractionResult> {
  const res = await fetch(
    `${API_BASE}/marketplace/listings/${input.listingId}/buy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ quantity: input.quantity }),
    },
  );
  if (!res.ok) {
    const message = await readConflictErrorMessage(
      res,
      "Failed to buy fraction",
    );
    throw new Error(message);
  }
  return res.json();
}

export interface BuyFractionInput {
  listingId: string;
  /** Number of fractions to purchase. */
  quantity: number;
}

export async function cancelLimitOrder(orderId: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/marketplace/limit-orders/${encodeURIComponent(orderId)}/cancel`,
    { method: "POST" },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to cancel limit order");
    throw new Error(msg);
  }
}

export async function claimAllDividends(): Promise<InvestorDividendsResponse> {
  const res = await fetch(`${API_BASE}/investor/claim-dividends`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Failed to claim dividends");
  const payload = await res.json();
  // Backend may return the refreshed summary or just success.
  if (
    payload &&
    (payload.claimable ||
      payload.claimsByCycle ||
      payload.total_earned !== undefined)
  ) {
    return normalizeInvestorDividends(payload);
  }
  return fetchInvestorDividends();
}

export async function claimAllYieldTranches(
  walletAddress: string,
): Promise<ClaimTrancheResult> {
  const res = await fetch(`${API_BASE}/investor/yield-vesting/claim-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet_address: walletAddress }),
  });
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to claim all tranches");
    throw new Error(msg);
  }
  return res.json();
}

export async function claimDividendCycle(
  cycleId: string,
): Promise<{ success: boolean; transaction_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/investor/dividends/${encodeURIComponent(cycleId)}/claim`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    },
  );
  if (!res.ok) throw new Error("Failed to claim dividend");
  return res.json();
}

export async function claimYieldTranche(
  trancheId: string,
): Promise<ClaimTrancheResult> {
  const res = await fetch(
    `${API_BASE}/investor/yield-vesting/${encodeURIComponent(trancheId)}/claim`,
    { method: "POST" },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to claim tranche");
    throw new Error(msg);
  }
  return res.json();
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

export async function deleteDraftInvoice(
  id: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/invoices/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to delete draft invoice");
  return res.json();
}

export interface EmailNotificationPreference {
  event_type: EmailNotificationType;
  email: boolean;
}

export type EmailNotificationType =
  | "settlement"
  | "kyc_status"
  | "watchlist_invoice_match"
  | "secondary_market_sale"
  | "invoice_decision";

export interface FeeTierInfo {
  fee_percentage: number;
  tier_label: string;
  volume_24h: number;
  tiers: FeeTierEntry[];
  is_lowest_tier: boolean;
}

export async function fetchAccreditationStatus(
  walletAddress: string,
  token?: string,
): Promise<AccreditationStatus> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(walletAddress)}/accreditation`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch accreditation status");
  return normalizeAccreditationStatus(await res.json(), walletAddress);
}

export async function fetchActiveLimitOrders(
  walletAddress: string,
): Promise<LimitOrder[]> {
  const url = new URL(
    `${API_BASE}/marketplace/limit-orders`,
    typeof window !== "undefined" ? window.location.href : "http://localhost",
  );
  url.searchParams.set("address", walletAddress);
  url.searchParams.set("status", "open");
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error("Failed to fetch limit orders");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.orders ?? []);
}

export interface LimitOrderHistoryResponse {
  orders: LimitOrder[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchLimitOrderHistory(
  walletAddress: string,
  cursor?: string,
  limit = 10,
): Promise<LimitOrderHistoryResponse> {
  const params = new URLSearchParams({
    address: walletAddress,
    limit: String(limit),
  });
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(
    `${API_BASE}/marketplace/limit-orders/history?${params.toString()}`,
  );
  if (!res.ok) throw new Error("Failed to fetch limit order history");
  const json = await res.json();
  return {
    orders: Array.isArray(json) ? json : (json.orders ?? []),
    has_more: Array.isArray(json) ? false : Boolean(json?.has_more ?? false),
    next_cursor: Array.isArray(json) ? null : (json?.next_cursor ?? null),
  };
}

export async function fetchAdminUsers(
  search = "",
  cursor?: string,
  token?: string,
): Promise<AdminUsersResponse> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/admin/users?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to fetch users"));
  }
  return res.json();
}

export async function fetchCreatorProfile(
  wallet: string,
  cursor?: string,
): Promise<CreatorProfileResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/creators/${wallet}?${params}`);
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Failed to fetch creator profile"),
    );
  }
  return normalizeCreatorProfile(await res.json());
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

export async function fetchEmailNotificationPreferences(): Promise<
  EmailNotificationPreference[]
> {
  const res = await fetch(`${API_BASE}/notifications/preferences/email`);
  if (!res.ok) throw new Error("Failed to fetch notification preferences");
  return res.json();
}

export async function fetchFeeTier(): Promise<FeeTierInfo> {
  const res = await fetch(`${API_BASE}/protocol/fee-tier`);
  if (!res.ok) throw new Error("Failed to fetch fee tier");
  return normalizeFeeTierInfo(await res.json());
}

export async function fetchInvestorDividends(): Promise<InvestorDividendsResponse> {
  const res = await fetch(`${API_BASE}/investor/dividends`);
  if (!res.ok) throw new Error("Failed to fetch dividends");
  return normalizeInvestorDividends(await res.json());
}

export async function fetchInvestorReputation(
  wallet: string,
): Promise<InvestorReputation> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/reputation`,
  );
  if (!res.ok) throw new Error("Failed to fetch investor reputation");
  return normalizeInvestorReputation(await res.json(), wallet);
}

export async function fetchInvoiceDemandMetrics(
  invoiceId: string,
): Promise<InvoiceDemandMetrics> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/demand-metrics`,
  );
  if (!res.ok) throw new Error("Failed to fetch demand metrics");
  return normalizeInvoiceDemandMetrics(await res.json(), invoiceId);
}

export async function fetchInvoiceFundingProgress(
  invoiceId: string,
): Promise<InvoiceFundingProgress> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/funding-progress`,
  );
  if (!res.ok) throw new Error("Failed to fetch funding progress");
  return normalizeInvoiceFundingProgress(await res.json(), invoiceId);
}

export async function fetchInvoicePriceHistory(
  invoiceId: string,
  range: PriceHistoryRangeParam = "all",
  signal?: AbortSignal,
): Promise<InvoicePriceHistory> {
  const res = await fetch(
    `${API_BASE}/marketplace/invoices/${invoiceId}/price-history?range=${range}`,
    { signal },
  );
  if (!res.ok) throw new Error("Failed to fetch invoice price history");

  const payload = await res.json();
  return normalizeInvoicePriceHistory(payload, invoiceId);
}

export async function fetchInvoiceProtection(
  invoiceId: string,
): Promise<InvoiceProtectionInfo> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/protection`,
  );
  if (!res.ok) throw new Error("Failed to fetch sell tax info");
  return normalizeProtectionInfo(await res.json(), invoiceId);
}

export async function fetchInvoiceRating(
  invoiceId: string,
  walletAddress?: string | null,
): Promise<InvoiceRatingSummary> {
  const query = walletAddress
    ? `?wallet=${encodeURIComponent(walletAddress)}`
    : "";
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/rating${query}`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice rating");
  return normalizeInvoiceRating(await res.json(), invoiceId);
}

export async function fetchIssuerEarnings(
  cursor?: string,
  token?: string,
): Promise<IssuerEarningsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(`${API_BASE}/issuer/earnings?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch issuer earnings");
  const payload = await res.json();
  return {
    summary: normalizeIssuerEarningsSummary(payload.summary ?? payload),
    invoices: (payload.invoices ?? []).map(normalizeIssuerInvoiceEarning),
    has_more: payload.has_more ?? false,
    next_cursor: payload.next_cursor ?? null,
  };
}

export async function fetchKycHistory(
  wallet: string,
  cursor?: string,
  token?: string,
): Promise<KycHistoryResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(
    `${API_BASE}/admin/users/${wallet}/kyc/history?${params}`,
    {
      headers: authHeaders(token),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to fetch KYC history"));
  }
  return res.json();
}

export async function fetchLeaderboard(): Promise<LeaderboardInvestor[]> {
  const res = await fetch(`${API_BASE}/leaderboard`);
  if (!res.ok) throw new Error("Failed to fetch leaderboard");
  const payload = await res.json();
  const list = Array.isArray(payload) ? payload : (payload.investors ?? []);
  return list.map(normalizeLeaderboardInvestor);
}

export async function fetchNotificationPreferences(): Promise<
  NotificationPreference[]
> {
  const res = await fetch(`${API_BASE}/notifications/preferences`);
  if (!res.ok) throw new Error("Failed to fetch notification preferences");
  return res.json();
}

export async function fetchPlatformActivity(
  limit = 20,
): Promise<PlatformActivityEvent[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  const res = await fetch(`${API_BASE}/activity?${params}`);
  if (!res.ok) throw new Error("Failed to fetch platform activity");
  const payload = await res.json();
  const events = Array.isArray(payload)
    ? payload
    : (payload.events ?? payload.activity ?? []);
  return events.map(normalizePlatformActivityEvent).slice(0, limit);
}

export async function fetchResaleListings(
  filters: ResaleListingFilters = {},
  signal?: AbortSignal,
): Promise<ResaleListingsResponse> {
  const params = buildResaleListingParams(filters);
  const query = params.toString();
  const res = await fetch(
    `${API_BASE}/marketplace/listings${query ? `?${query}` : ""}`,
    { signal },
  );
  if (!res.ok) throw new Error("Failed to fetch resale listings");

  const payload = await res.json();
  const rawList: unknown[] = Array.isArray(payload)
    ? payload
    : arrayField(asRecord(payload), ["listings"]);

  return {
    listings: rawList.map(normalizeResaleListing),
    has_more: Boolean(payload?.has_more ?? false),
    next_cursor: payload?.next_cursor ?? null,
  };
}

export async function fetchYieldVesting(
  walletAddress: string,
): Promise<InvoiceYieldVesting[]> {
  const res = await fetch(
    `${API_BASE}/investor/yield-vesting?address=${encodeURIComponent(walletAddress)}`,
  );
  if (!res.ok) throw new Error("Failed to fetch yield vesting");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.schedules ?? []);
}

export async function flagUser(
  wallet: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/flag`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to flag user"));
  }
  return res.json();
}

export function getReputationTier(score: number): ReputationTier {
  if (score >= 800) return "Verified";
  if (score >= 500) return "Trusted";
  return "New";
}

export interface InvestorReputation {
  wallet: string;
  score: number;
  tier: ReputationTier;
  investments_completed: number;
  governance_votes: number;
  platform_tenure_days: number;
  history: ReputationScoreHistoryPoint[];
}

export interface InvoiceDemandMetrics {
  invoice_id: string;
  /** Unique investors backing the invoice, as reported by the API. */
  investor_count: number;
  /** Face value committed in the last 24 hours. */
  raised_last_24h: number;
  /** Total raised, so the 24h rate can be expressed as a percentage. */
  raised: number;
  target: number;
  /** When the invoice was funded; `null` while it is still open. */
  funded_at: string | null;
}

export interface InvoiceFundingProgress {
  invoice_id: string;
  raised: number;
  target: number;
  investor_count: number;
  is_fully_funded: boolean;
}

export interface InvoicePriceHistory {
  invoice_id: string;
  /** Ask price of the invoice's current active listing, or null if it isn't currently listed. */
  current_ask_price: number | null;
  history: InvoicePriceHistoryPoint[];
}

export interface InvoicePriceHistoryPoint {
  date: string;
  price: number;
  quantity: number;
}

export interface InvoiceProtectionInfo {
  invoice_id: string;
  sell_tax_percentage: number;
  buyback_pool_balance: number;
}

export interface InvoiceRatingSummary {
  invoice_id: string;
  average_rating: number;
  rating_count: number;
  user_rating?: number | null;
  /** Count of ratings per star (1–5). Absent on older backend responses. */
  distribution?: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface InvoiceYieldVesting {
  invoice_id: string;
  invoice_title: string;
  total_yield: number;
  claimed_yield: number;
  tranches: YieldTranche[];
}

export function isAccreditedForInvoice(
  tier: AccreditationTier,
  faceValue: number,
  threshold: number,
): boolean {
  if (faceValue < threshold) return true;
  return tier === "accredited" || tier === "qualified";
}

export interface IssuerInvoiceEarning {
  invoice_id: string;
  invoice_title: string;
  face_value: number;
  funded_date: string;
  gross_proceeds: number;
  platform_fee: number;
  net_payout: number;
  payout_status: IssuerPayoutStatus;
  transaction_hash?: string;
}

export interface LeaderboardInvestor {
  address: string;
  total_committed: number;
  invoice_count: number;
}

export interface LimitOrder {
  id: string;
  audit_id?: string;
  invoice_id: string;
  investor_address: string;
  fraction_amount: number;
  max_price_per_fraction: number;
  total_escrowed: number;
  status: "open" | "filled" | "cancelled" | "expired";
  created_at: string;
}

export function normalizeAdminUsersExtendedResponse(
  input: unknown,
): AdminUsersExtendedResponse {
  const raw = asRecord(input);
  const list = Array.isArray(input) ? input : arrayField(raw, ["users"]);
  return {
    users: list.map(normalizeAdminUserRowExtended),
    has_more: booleanField(raw, ["has_more"]),
    next_cursor: nullableStringField(raw, ["next_cursor"]),
  };
}

export function normalizeNotification(input: unknown): NotificationItem {
  const raw = asRecord(input);
  const read = booleanField(raw, ["read", "is_read"]);
  return {
    id: stringField(raw, ["id"]),
    title: optionalStringField(raw, ["title"]),
    message: optionalStringField(raw, ["message"]),
    body: optionalStringField(raw, ["body", "description"]),
    link: optionalStringField(raw, ["link", "url"]),
    type: optionalStringField(raw, ["type", "event_type", "eventType"]),
    invoice_id: optionalStringField(raw, ["invoice_id", "invoiceId"]),
    read,
    is_read: read,
    created_at: optionalStringField(raw, ["created_at", "createdAt"]),
    createdAt: optionalStringField(raw, ["createdAt", "created_at"]),
  };
}

export interface NotificationPreference {
  event_type: NotificationEventType;
  email: boolean;
  in_app: boolean;
}

export async function placeLimitOrder(
  input: PlaceLimitOrderInput,
): Promise<PlaceLimitOrderResult> {
  const res = await fetch(`${API_BASE}/marketplace/limit-orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      invoice_id: input.invoice_id,
      fraction_amount: input.fraction_amount,
      max_price_per_fraction: input.max_price_per_fraction,
    }),
  });
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to place limit order");
    throw new Error(msg);
  }
  return res.json();
}

export interface PlaceLimitOrderInput {
  invoice_id: string;
  fraction_amount: number;
  max_price_per_fraction: number;
}

export interface PlatformActivityEvent {
  id: string;
  type: PlatformActivityEventType;
  invoice_id: string;
  title: string;
  amount?: number;
  created_at: string;
}

export type PlatformActivityEventType =
  | "new_investment"
  | "invoice_funded"
  | "invoice_settled"
  | "new_listing";

export type PriceHistoryRangeParam = "7d" | "30d" | "all";

export interface ResaleListingFilters {
  invoiceId?: string;
  invoiceType?: string;
  minYield?: number;
  maxYield?: number;
  minPrice?: number;
  maxPrice?: number;
  /** Only listings maturing within this many days. */
  maxDaysToMaturity?: number;
}

export async function saveEmailNotificationPreferences(
  preferences: EmailNotificationPreference[],
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/notifications/preferences/email`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preferences }),
  });
  if (!res.ok) throw new Error("Failed to save notification preferences");
  return res.json();
}

export function sortNotificationsByRecency(
  notifications: NotificationItem[],
): NotificationItem[] {
  return [...notifications].sort((a, b) => {
    const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
    const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
    // Items with no timestamp sort last rather than jumping to the top.
    if (a.created_at && !b.created_at) return -1;
    if (!a.created_at && b.created_at) return 1;
    return bTime - aTime;
  });
}

export async function submitDraftInvoice(
  id: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/invoices/${id}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
  });
  if (!res.ok) throw new Error("Failed to submit invoice for review");
  return res.json();
}

export async function submitInvoiceRating(
  invoiceId: string,
  rating: number,
  walletAddress?: string,
  token?: string,
): Promise<InvoiceRatingSummary> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/rating`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ rating, wallet: walletAddress }),
    },
  );
  if (!res.ok) throw new Error("Failed to submit rating");
  return normalizeInvoiceRating(await res.json(), invoiceId);
}

export async function suspendAdminUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/suspend`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to suspend user"));
  }
  return res.json();
}

export async function transferInvoiceFractions(
  invoiceId: string,
  recipient: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean; transaction_hash: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/transfer-fractions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({
        recipient,
        quantity,
        wallet: walletAddress,
      }),
    },
  );
  if (!res.ok) throw new Error("Failed to transfer invoice fractions");
  return res.json();
}

export async function transferInvoicePosition(
  invoiceId: string,
  buyer: string,
  salePriceXlm: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/invoices/${invoiceId}/transfer-position`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({
        buyer,
        sale_price: salePriceXlm,
        wallet: walletAddress,
      }),
    },
  );
  if (!res.ok) throw new Error("Failed to transfer position");
  return res.json();
}

export async function unflagUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/unflag`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to unflag user"));
  }
  return res.json();
}

export async function unsuspendAdminUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/unsuspend`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to unsuspend user"));
  }
  return res.json();
}

export async function updateAdminUserRole(
  wallet: string,
  role: AdminUserRole,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to update role"));
  }
  return res.json();
}

export async function updateUserKycStatus(
  wallet: string,
  status: KycStatus,
  reason?: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/kyc`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ status, reason }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to update KYC status"));
  }
  return res.json();
}

export async function uploadDocumentToIpfs(
  file: File,
  token?: string,
): Promise<IpfsUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/ipfs/upload`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  if (!res.ok) throw new Error("Document upload failed");
  return res.json();
}

export interface InvoiceExtractionStarted {
  jobId: string;
}

export interface InvoiceExtractionStatus {
  status: "processing" | "completed" | "failed";
  fields?: Record<string, { value: string | number | null; confidence: number }>;
  error?: string;
}

export async function extractInvoiceDocument(
  file: File,
  token?: string,
): Promise<InvoiceExtractionStarted> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/invoices/extract`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  if (!res.ok) throw new Error("Unsupported or unreadable file");
  const payload = await res.json();
  return { jobId: String(payload.jobId ?? payload.job_id ?? "") };
}

export async function fetchInvoiceExtraction(
  jobId: string,
  token?: string,
): Promise<InvoiceExtractionStatus> {
  const res = await fetch(`${API_BASE}/invoices/extract/${encodeURIComponent(jobId)}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Could not retrieve extraction result");
  const payload = await res.json();
  return {
    status: payload.status === "completed" ? "completed" : payload.status === "failed" ? "failed" : "processing",
    fields: payload.fields,
    error: payload.error,
  };
}

export async function withdrawIssuerEarnings(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean; transaction_hash?: string }> {
  const res = await fetch(`${API_BASE}/issuer/earnings/${invoiceId}/withdraw`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
  });
  if (!res.ok) throw new Error("Failed to submit withdrawal");
  return res.json();
}

export interface YieldTranche {
  id: string;
  invoice_id: string;
  invoice_title: string;
  tranche_index: number;
  total_tranches: number;
  total_yield: number;
  amount: number;
  claimed: boolean;
  release_timestamp: string;
}

export interface ProtocolStatus {
  min_investment: number;
  [key: string]: unknown;
}

export interface BuyFractionResult {
  success: boolean;
  transaction_hash?: string;
  /** Remaining quantity reported by the contract after the transfer. */
  remaining_quantity?: number;
}

export interface InvestorDividendsResponse {
  total_earned: number;
  total_pending: number;
  claimable: DividendCycle[];
  history: DividendClaimRecord[];
}

export interface ClaimTrancheResult {
  success: boolean;
  transaction_hash?: string;
  claimed_amount: number;
}

export interface DefaultResolutionHolder {
  address: string;
  investment_amount: number;
  recovery_amount: number;
  recovery_paid: boolean;
}

export interface FeeTierEntry {
  tier: string;
  min_volume: number;
  fee_percentage: number;
}

export interface AdminUsersResponse {
  users: AdminUserRow[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface CreatorProfileResponse {
  wallet: string;
  display_name?: string | null;
  displayName?: string | null;
  joined_at: string;
  joinedAt?: string;
  kyc_verified: boolean;
  kycVerified?: boolean;
  stats: CreatorProfileStats;
  invoices: CreatorProfileInvoice[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface IssuerEarningsResponse {
  summary: IssuerEarningsSummary;
  invoices: IssuerInvoiceEarning[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface KycHistoryResponse {
  history: KycHistoryEntry[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface ResaleListingsResponse {
  listings: ResaleListing[];
  has_more: boolean;
  next_cursor: string | null;
}

export type ReputationTier = "Verified" | "Trusted" | "New";

export interface ReputationScoreHistoryPoint {
  date: string;
  score: number;
}

export type IssuerPayoutStatus = "pending" | "paid" | "processing";

export interface AdminUsersExtendedResponse {
  users: AdminUserRowExtended[];
  has_more: boolean;
  next_cursor: string | null;
}

const ADMIN_USER_ROLES: AdminUserRole[] = ["user", "seller", "admin"];

export function normalizeAdminUserRowExtended(
  input: unknown,
): AdminUserRowExtended {
  const raw = asRecord(input);
  const accreditation = stringField(
    raw,
    ["accreditation_tier", "accreditationTier"],
    "unaccredited",
  ).toLowerCase();
  const flagged = booleanField(raw, ["flagged", "is_flagged", "isFlagged"]);

  return {
    wallet: stringField(raw, ["wallet", "address"]),
    role: enumField(raw, ["role"], ADMIN_USER_ROLES, "user"),
    suspended: booleanField(raw, ["suspended"]),
    joined_at: stringField(raw, ["joined_at", "joinedAt", "created_at"]),
    email: stringField(raw, ["email"]),
    kyc_status: flagged
      ? "flagged"
      : normalizeKycStatus(firstDefined(raw, ["kyc_status", "kycStatus"])),
    kyc_submitted_at: optionalStringField(raw, [
      "kyc_submitted_at",
      "kycSubmittedAt",
      "submitted_at",
    ]),
    accreditation_tier:
      ADMIN_USER_ACCREDITATION_TIERS.find(
        (option) => option === accreditation,
      ) ?? "unaccredited",
    flagged,
    flag_reason: optionalStringField(raw, ["flag_reason", "flagReason"]),
  };
}

export interface PlaceLimitOrderResult {
  success: boolean;
  order: LimitOrder;
  transaction_hash?: string;
}

export interface IpfsUploadResult {
  cid: string;
  url: string;
}

export interface DividendCycle {
  cycle: string;
  cycle_id?: string;
  amount: number;
  distribution_date: string;
  claimable: boolean;
  claimed?: boolean;
  transaction_hash?: string | null;
}

export interface DividendClaimRecord {
  cycle: string;
  amount: number;
  claimed_at: string;
  transaction_hash: string;
}

export interface CreatorProfileStats {
  total_invoices: number;
  total_funded: number;
  settlement_success_rate: number;
}

export interface CreatorProfileInvoice {
  id: string;
  title: string;
  amount: number;
  funded_amount: number;
  status: Invoice["status"];
  created_at: string;
}

export interface IssuerEarningsSummary {
  gross_proceeds: number;
  platform_fee: number;
  net_payout: number;
}

export interface KycHistoryEntry {
  id: string;
  wallet: string;
  status: KycStatus;
  submitted_at: string;
  reviewed_at?: string;
  reviewed_by?: string;
  rejection_reason?: string;
  documents: string[];
}

/* ─── Restored internal helpers ─── */

async function readConflictErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload = await res.json();
    const message = payload?.message ?? payload?.error;
    return typeof message === "string" && message.length > 0
      ? message
      : fallback;
  } catch {
    return fallback;
  }
}

function normalizeInvestorDividends(
  input: unknown,
): InvestorDividendsResponse {
  const raw = asRecord(input);
  const claimable = arrayField(raw, [
    "claimable",
    "claimsByCycle",
    "cycles",
  ]).map(normalizeDividendCycle);
  const history = arrayField(raw, ["history", "claimed"]).map(
    normalizeDividendClaimRecord,
  );
  const total_pending = numberField(raw, [
    "total_pending",
    "totalPending",
    "pendingClaims",
  ]);
  const total_earned = numberField(raw, [
    "total_earned",
    "totalEarned",
    "totalEarnedXlm",
  ]);
  // Aggregate fallback when backend only sends cycles.
  const pendingFallback = claimable
    .filter((c) => c.claimable && !c.claimed)
    .reduce((sum, c) => sum + c.amount, 0);
  const earnedFallback =
    pendingFallback + history.reduce((sum, h) => sum + h.amount, 0);
  return {
    total_earned: total_earned || earnedFallback,
    total_pending:
      raw.total_pending !== undefined ? total_pending : pendingFallback,
    claimable,
    history,
  };
}

function normalizeAccreditationStatus(
  input: unknown,
  wallet: string,
): AccreditationStatus {
  const raw = asRecord(input);
  return {
    wallet: stringField(raw, ["wallet", "address"], wallet),
    tier: normalizeAccreditationTier(
      firstDefined(raw, ["tier", "accreditation_tier", "accreditationTier"]),
    ),
    high_value_threshold: numberField(
      raw,
      ["high_value_threshold", "highValueThreshold", "threshold"],
      100_000,
    ),
    expires_at: nullableStringField(raw, ["expires_at", "expiresAt"]),
  };
}

const INVOICE_STATUSES: Invoice["status"][] = [
  "draft",
  "pending",
  "open",
  "funded",
  "settled",
  "rejected",
  "defaulted",
  "cancelled",
];

function normalizeCreatorProfileInvoice(
  input: unknown,
): CreatorProfileInvoice {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id"]),
    title: stringField(raw, ["title"]),
    amount: numberField(raw, ["amount"]),
    funded_amount: numberField(raw, ["funded_amount", "fundedAmount"]),
    status: enumField(raw, ["status"], INVOICE_STATUSES, "draft"),
    created_at: stringField(raw, ["created_at", "createdAt"]),
  };
}

function normalizeCreatorProfile(input: unknown): CreatorProfileResponse {
  const raw = asRecord(input);
  const stats = recordField(raw, ["stats"]) ?? {};
  return {
    wallet: stringField(raw, ["wallet", "address"]),
    display_name: nullableStringField(raw, ["display_name", "displayName"]),
    joined_at: stringField(raw, ["joined_at", "joinedAt", "created_at"]),
    kyc_verified: booleanField(raw, ["kyc_verified", "kycVerified"]),
    stats: {
      total_invoices:
        nullableNumberField(stats, ["total_invoices"]) ??
        numberField(raw, ["total_invoices"]),
      total_funded:
        nullableNumberField(stats, ["total_funded"]) ??
        numberField(raw, ["total_funded"]),
      settlement_success_rate:
        nullableNumberField(stats, ["settlement_success_rate"]) ??
        numberField(raw, ["settlement_success_rate"]),
    },
    invoices: arrayField(raw, ["invoices"]).map(
      normalizeCreatorProfileInvoice,
    ),
    has_more: booleanField(raw, ["has_more"]),
    next_cursor: nullableStringField(raw, ["next_cursor"]),
  };
}

function normalizeFeeTierInfo(input: unknown): FeeTierInfo {
  const raw = asRecord(input);
  const tiers = Array.isArray(raw.tiers)
    ? raw.tiers.map(normalizeFeeTierEntry)
    : FEE_TIERS;
  const fee_percentage = numberField(raw, [
    "fee_percentage",
    "feePercentage",
    "fee",
  ]);
  const tier_label = stringField(raw, ["tier_label", "tierLabel", "tier"]);
  const volume_24h = numberField(raw, ["volume_24h", "volume24h", "volume"]);
  const lowestFee = Math.min(
    ...tiers.map((t: FeeTierEntry) => t.fee_percentage),
  );
  return {
    fee_percentage,
    tier_label,
    volume_24h,
    tiers,
    is_lowest_tier:
      typeof raw.is_lowest_tier === "boolean"
        ? raw.is_lowest_tier
        : fee_percentage <= lowestFee,
  };
}

const REPUTATION_TIERS: ReputationTier[] = ["Verified", "Trusted", "New"];

function normalizeInvestorReputation(
  input: unknown,
  wallet: string,
): InvestorReputation {
  const raw = asRecord(input);
  const score = numberField(raw, [
    "score",
    "reputation_score",
    "reputationScore",
  ]);
  const breakdown = recordField(raw, ["breakdown"]) ?? raw;
  const countFrom = (keys: readonly string[]): number =>
    nullableNumberField(raw, keys) ?? numberField(breakdown, keys);
  return {
    wallet: stringField(raw, ["wallet", "address"], wallet),
    score,
    tier: enumField(raw, ["tier"], REPUTATION_TIERS, getReputationTier(score)),
    investments_completed: countFrom([
      "investments_completed",
      "investmentsCompleted",
    ]),
    governance_votes: countFrom(["governance_votes", "governanceVotes"]),
    platform_tenure_days:
      nullableNumberField(raw, [
        "platform_tenure_days",
        "platformTenureDays",
        "tenure_days",
      ]) ??
      numberField(breakdown, ["platform_tenure_days", "platformTenureDays"]),
    history: normalizeReputationHistory(
      firstDefined(raw, ["history", "score_history"]) ?? raw,
    ),
  };
}

function normalizeInvoiceDemandMetrics(
  input: unknown,
  invoiceId: string,
): InvoiceDemandMetrics {
  const raw = asRecord(input);
  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    investor_count: numberField(raw, ["investor_count", "investorCount"]),
    raised_last_24h: numberField(raw, [
      "raised_last_24h",
      "raisedLast24h",
      "last_24h",
    ]),
    raised: numberField(raw, ["raised", "funded"]),
    target: numberField(raw, ["target", "amount", "face_value"]),
    funded_at: nullableStringField(raw, ["funded_at", "fundedAt"]),
  };
}

/** Coerces an API value to a finite number, or null when it is not one. */
function toFiniteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Normalises the NAV payload (#546).
 *
 * The endpoint has shipped under a few field spellings, so each value is read
 * from the names it could plausibly carry. A payload with neither a NAV nor a
 * price is treated as "no NAV" so the UI stays hidden rather than rendering
 * empty figures.
 */
function normalizeInvoiceNav(
  input: unknown,
  invoiceId: string,
): InvoiceNav | null {
  if (!isRecord(input)) return null;
  const raw = input;

  const nav = toFiniteNumberOrNull(
    firstDefined(raw, [
      "nav_per_fraction",
      "navPerFraction",
      "nav",
      "fair_value",
      "fairValue",
    ]),
  );
  const price = toFiniteNumberOrNull(
    firstDefined(raw, [
      "current_price",
      "currentPrice",
      "price",
      "fraction_price",
      "fractionPrice",
    ]),
  );
  if (nav === null && price === null) return null;

  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    nav_per_fraction: nav,
    current_price: price,
    computed_at: nullableStringField(raw, [
      "computed_at",
      "computedAt",
      "as_of",
      "asOf",
      "updated_at",
      "updatedAt",
    ]),
  };
}

function normalizeInvoiceFundingProgress(
  input: unknown,
  invoiceId: string,
): InvoiceFundingProgress {
  const raw = asRecord(input);
  const target = numberField(raw, ["target", "amount", "face_value"]);
  const raised = numberField(raw, ["raised", "funded", "raised_amount"]);
  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    raised,
    target,
    investor_count: numberField(raw, ["investor_count", "investorCount"]),
    is_fully_funded:
      typeof raw.is_fully_funded === "boolean"
        ? raw.is_fully_funded
        : target > 0 && raised >= target,
  };
}

function normalizeInvoicePriceHistory(
  input: unknown,
  invoiceId: string,
): InvoicePriceHistory {
  const raw = asRecord(input);
  const list = Array.isArray(input)
    ? input
    : arrayField(raw, ["history", "points"]);
  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    current_ask_price: nullableNumberField(raw, [
      "current_ask_price",
      "currentAskPrice",
    ]),
    history: list.map(normalizeInvoicePriceHistoryPoint),
  };
}

function normalizeProtectionInfo(
  input: unknown,
  invoiceId: string,
): InvoiceProtectionInfo {
  const raw = asRecord(input);
  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    sell_tax_percentage: numberField(raw, [
      "sell_tax_percentage",
      "sellTaxPercentage",
      "sell_tax",
    ]),
    buyback_pool_balance: numberField(raw, [
      "buyback_pool_balance",
      "buybackPoolBalance",
      "buyback_pool",
    ]),
  };
}

function normalizeInvoiceRating(
  input: unknown,
  invoiceId: string,
): InvoiceRatingSummary {
  const raw = asRecord(input);
  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"], invoiceId),
    average_rating: numberField(raw, [
      "average_rating",
      "averageRating",
      "average",
    ]),
    rating_count: numberField(raw, ["rating_count", "ratingCount", "count"]),
    user_rating: nullableNumberField(raw, ["user_rating", "userRating"]),
    distribution: normalizeRatingDistribution(
      firstDefined(raw, ["distribution", "star_distribution"]),
    ),
  };
}

function normalizeRatingDistribution(
  input: unknown,
): Record<1 | 2 | 3 | 4 | 5, number> | undefined {
  if (!isRecord(input)) return undefined;
  return {
    1: numberField(input, ["1"]),
    2: numberField(input, ["2"]),
    3: numberField(input, ["3"]),
    4: numberField(input, ["4"]),
    5: numberField(input, ["5"]),
  };
}

function normalizeIssuerEarningsSummary(
  input: unknown,
): IssuerEarningsSummary {
  const raw = asRecord(input);
  return {
    gross_proceeds: numberField(raw, ["gross_proceeds", "grossProceeds"]),
    platform_fee: numberField(raw, ["platform_fee", "platformFee"]),
    net_payout: numberField(raw, ["net_payout", "netPayout"]),
  };
}

const ISSUER_PAYOUT_STATUSES: IssuerPayoutStatus[] = [
  "pending",
  "paid",
  "processing",
];

function normalizeIssuerInvoiceEarning(input: unknown): IssuerInvoiceEarning {
  const raw = asRecord(input);
  return {
    invoice_id: stringField(raw, ["invoice_id", "invoiceId", "id"]),
    invoice_title: stringField(raw, ["invoice_title", "invoiceTitle", "title"]),
    face_value: numberField(raw, ["face_value", "faceValue", "amount"]),
    funded_date: stringField(raw, ["funded_date", "fundedDate", "funded_at"]),
    gross_proceeds: numberField(raw, ["gross_proceeds", "grossProceeds"]),
    platform_fee: numberField(raw, ["platform_fee", "platformFee"]),
    net_payout: numberField(raw, ["net_payout", "netPayout"]),
    payout_status: enumField(
      raw,
      ["payout_status", "payoutStatus"],
      ISSUER_PAYOUT_STATUSES,
      "pending",
    ),
    transaction_hash: optionalStringField(raw, [
      "transaction_hash",
      "transactionHash",
    ]),
  };
}

function normalizeLeaderboardInvestor(input: unknown): LeaderboardInvestor {
  const raw = asRecord(input);
  return {
    address: stringField(raw, [
      "address",
      "wallet",
      "wallet_address",
      "walletAddress",
    ]),
    total_committed: numberField(raw, [
      "total_committed",
      "totalCommitted",
      "total",
    ]),
    invoice_count: numberField(raw, [
      "invoice_count",
      "invoiceCount",
      "invoices_count",
    ]),
  };
}

function normalizePlatformActivityEvent(
  input: unknown,
): PlatformActivityEvent {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id", "event_id", "eventId"]),
    type: normalizePlatformActivityType(
      firstDefined(raw, ["type", "event_type", "eventType"]),
    ),
    invoice_id: stringField(raw, ["invoice_id", "invoiceId", "invoice"]),
    title: stringField(raw, ["title", "invoice_title", "description"]),
    amount: optionalNumberField(raw, ["amount"]),
    created_at: stringField(raw, ["created_at", "createdAt", "timestamp"]),
  };
}

function buildResaleListingParams(
  filters: ResaleListingFilters = {},
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.invoiceType && filters.invoiceType !== "all") {
    params.set("invoice_type", filters.invoiceType);
  }
  if (filters.minYield !== undefined && filters.minYield > 0) {
    params.set("min_yield", String(filters.minYield));
  }
  if (filters.maxYield !== undefined && filters.maxYield > 0) {
    params.set("max_yield", String(filters.maxYield));
  }
  if (filters.minPrice !== undefined && filters.minPrice > 0) {
    params.set("min_price", String(filters.minPrice));
  }
  if (filters.maxPrice !== undefined && filters.maxPrice > 0) {
    params.set("max_price", String(filters.maxPrice));
  }
  if (
    filters.maxDaysToMaturity !== undefined &&
    filters.maxDaysToMaturity > 0
  ) {
    params.set("max_days_to_maturity", String(filters.maxDaysToMaturity));
  }
  return params;
}

const RESALE_LISTING_STATUSES: ResaleListingStatus[] = [
  "active",
  "sold",
  "cancelled",
];

function normalizeResaleListing(input: unknown): ResaleListing {
  const raw = asRecord(input);
  const quantity = numberField(raw, ["quantity", "shares", "shares_offered"]);
  const remaining = numberField(
    raw,
    ["remaining_quantity", "remaining", "shares_remaining"],
    quantity,
  );

  return {
    id: stringField(raw, ["id", "listing_id"]),
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"]),
    invoice_title: stringField(raw, ["invoice_title", "invoiceTitle", "title"]),
    invoice_type: stringField(raw, ["invoice_type", "invoiceType"], "other"),
    seller: stringField(raw, ["seller", "seller_address"]),
    quantity,
    remaining_quantity: remaining,
    ask_price: numberField(raw, ["ask_price", "askPrice", "price"]),
    maturity_value: numberField(raw, [
      "maturity_value",
      "maturityValue",
      "face_value",
    ]),
    maturity_date: stringField(raw, [
      "maturity_date",
      "maturityDate",
      "due_date",
    ]),
    listed_at: stringField(raw, ["listed_at", "listedAt", "created_at"]),
    status: enumField(raw, ["status"], RESALE_LISTING_STATUSES, "active"),
  };
}

function normalizeKycStatus(input: unknown): KycStatus {
  const v = stringFrom(input)
    .toLowerCase()
    .replace(/[-\s]/g, "_");
  const known = KYC_STATUSES.find((option) => option === v);
  if (known) return known;
  if (v === "notsubmitted" || v === "none" || v === "missing")
    return "not_submitted";
  if (v === "in_review" || v === "inreview" || v === "under_review")
    return "flagged";
  return "not_submitted";
}

const ADMIN_USER_ACCREDITATION_TIERS: AdminUserRowExtended["accreditation_tier"][] =
  ["unaccredited", "accredited", "qualified"];

function normalizeDividendCycle(input: unknown): DividendCycle {
  const raw = asRecord(input);
  const cycle = stringField(raw, ["cycle", "cycle_id", "cycleId", "id"]);
  const claimed = booleanField(raw, ["claimed"]);
  return {
    cycle,
    cycle_id: stringField(raw, ["cycle_id", "cycleId"], cycle),
    amount: numberField(raw, ["amount", "claimable_amount"]),
    distribution_date: stringField(raw, [
      "distribution_date",
      "distributionDate",
      "date",
      "created_at",
    ]),
    claimable:
      typeof raw.claimable === "boolean" ? raw.claimable : !claimed,
    claimed,
    transaction_hash: nullableStringField(raw, [
      "transaction_hash",
      "transactionHash",
    ]),
  };
}

function normalizeDividendClaimRecord(input: unknown): DividendClaimRecord {
  const raw = asRecord(input);
  return {
    cycle: stringField(raw, ["cycle", "cycle_id"]),
    amount: numberField(raw, ["amount"]),
    claimed_at: stringField(raw, ["claimed_at", "claimedAt", "date"]),
    transaction_hash: stringField(raw, [
      "transaction_hash",
      "transactionHash",
      "tx_hash",
    ]),
  };
}

function normalizeAccreditationTier(input: unknown): AccreditationTier {
  const v = stringFrom(input).toLowerCase();
  const known = ACCREDITATION_TIERS.find((option) => option === v);
  if (known) return known;
  if (v === "none" || v === "basic") return "unaccredited";
  if (v === "standard" || v === "verified") return "accredited";
  if (v === "institutional" || v === "sophisticated") return "qualified";
  return "unaccredited";
}

function normalizeFeeTierEntry(input: unknown): FeeTierEntry {
  const raw = asRecord(input);
  return {
    tier: stringField(raw, ["tier", "label", "name"]),
    min_volume: numberField(raw, ["min_volume", "minVolume", "threshold"]),
    fee_percentage: numberField(raw, [
      "fee_percentage",
      "feePercentage",
      "fee",
    ]),
  };
}

export const FEE_TIERS: FeeTierEntry[] = [
  { tier: "Standard", min_volume: 0, fee_percentage: 2.5 },
  { tier: "Silver", min_volume: 100_000, fee_percentage: 2.0 },
  { tier: "Gold", min_volume: 500_000, fee_percentage: 1.5 },
  { tier: "Platinum", min_volume: 1_000_000, fee_percentage: 1.0 },
];

function normalizeReputationHistory(
  input: unknown,
): ReputationScoreHistoryPoint[] {
  const list = Array.isArray(input)
    ? input
    : arrayField(asRecord(input), ["history", "points"]);
  return list.map((entry) => {
    const point = asRecord(entry);
    return {
      date: stringField(point, ["date", "timestamp", "created_at"]),
      score: numberField(point, ["score", "value"]),
    };
  });
}

function normalizeInvoicePriceHistoryPoint(
  input: unknown,
): InvoicePriceHistoryPoint {
  const raw = asRecord(input);
  return {
    date: stringField(raw, ["date", "timestamp", "listed_at", "created_at"]),
    price: numberField(raw, ["price", "ask_price", "askPrice"]),
    quantity: numberField(raw, ["quantity", "qty"]),
  };
}

function normalizePlatformActivityType(
  input: unknown,
): PlatformActivityEventType {
  const v = stringFrom(input).toLowerCase();
  const known = PLATFORM_ACTIVITY_TYPES.find((option) => option === v);
  if (known) return known;
  // Tolerate backend aliases.
  if (v === "investment" || v === "new investment") return "new_investment";
  if (v === "funded" || v === "invoice fully funded") return "invoice_funded";
  if (v === "settled" || v === "settlement") return "invoice_settled";
  if (v === "listing" || v === "new invoice") return "new_listing";
  return "new_listing";
}

export type ResaleListingStatus = "active" | "sold" | "cancelled";

const KYC_STATUSES: KycStatus[] = [
  "pending",
  "approved",
  "rejected",
  "flagged",
  "not_submitted",
];

const ACCREDITATION_TIERS: AccreditationTier[] = [
  "unaccredited",
  "accredited",
  "qualified",
];

const PLATFORM_ACTIVITY_TYPES: PlatformActivityEventType[] = [
  "new_investment",
  "invoice_funded",
  "invoice_settled",
  "new_listing",
];

// ---------------------------------------------------------------------------
// Maturity extension proposals
// ---------------------------------------------------------------------------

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
// ---------------------------------------------------------------------------

export interface IssuerBlacklistStatus {
  is_blacklisted: boolean;
  reason: string | null;
  blacklisted_at: string | null;
}

export async function fetchIssuerBlacklist(
  wallet: string,
): Promise<IssuerBlacklistStatus> {
  const res = await fetch(
    `${API_BASE}/issuers/${encodeURIComponent(wallet)}/blacklist`,
  );
  if (res.status === 404)
    return { is_blacklisted: false, reason: null, blacklisted_at: null };
  if (!res.ok) throw new Error("Failed to fetch issuer blacklist status");
  const raw = await res.json();
  return {
    is_blacklisted: Boolean(raw.is_blacklisted ?? raw.isBlacklisted),
    reason: raw.reason ?? null,
    blacklisted_at: raw.blacklisted_at ?? raw.blacklistedAt ?? null,
  };
}

/* ─── Investor onboarding bonus (#529) ─────────────────────────────────────── */

export interface OnboardingBonus {
  /** `true` once the wallet has claimed the bonus on its first investment. */
  is_claimed: boolean;
  /** Bonus yield in basis points; the chip falls back to 50 (0.5%) when absent. */
  bonus_yield_bps?: number;
}

/** Resolves `null` when the backend has no record of the wallet (404). */
export async function fetchOnboardingBonus(
  wallet: string,
): Promise<OnboardingBonus | null> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/onboarding-bonus`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch onboarding bonus");
  return res.json();
}

/* ─── Investor alert preferences (#531) ────────────────────────────────────── */

export interface AlertPreferences {
  settlement: boolean;
  kyc_expiry: boolean;
  watchlist_change: boolean;
  auto_invest: boolean;
  maturity_approaching: boolean;
}

/** Full alert payload: the per-event toggles plus the maturity reminder days (#542). */
export interface AlertPreferencesPayload extends AlertPreferences {
  /** Days before maturity that trigger a reminder, e.g. `[30, 7]`. */
  maturity_reminder_days: number[];
}

/** Resolves `null` for a wallet that has never saved preferences (404). */
export async function fetchAlertPreferences(
  wallet: string,
  token?: string,
): Promise<Partial<AlertPreferencesPayload> | null> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/alert-preferences`,
    {
      headers: authHeaders(token),
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch alert preferences");
  return res.json();
}

export interface SetAlertPreferencesResult {
  success: boolean;
  /** Soroban transaction hash for the `set_alert_preferences` call. */
  tx_hash?: string;
}

/** Submits the `set_alert_preferences` contract call with every toggle state. */
export async function setAlertPreferences(
  wallet: string,
  preferences: AlertPreferencesPayload,
  token?: string,
): Promise<SetAlertPreferencesResult> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/alert-preferences`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(preferences),
    },
  );
  if (!res.ok) throw new Error("Failed to save alert preferences");
  return res.json();
}

/* ─── Invoice performance leaderboard (#527) ───────────────────────────────── */

export const INVOICE_LEADERBOARD_METRICS = [
  "yield_rate",
  "settlement_speed",
  "issuer_reputation",
] as const;
export type InvoiceLeaderboardMetric =
  (typeof INVOICE_LEADERBOARD_METRICS)[number];

export interface InvoiceLeaderboardEntry {
  invoice_id: string;
  invoice_name: string;
  issuer: string;
  /** Yield %, average settlement days, or reputation 0-100, per the metric. */
  metric_value: number;
  sector: string;
}

export async function fetchInvoiceLeaderboard(
  metric: InvoiceLeaderboardMetric,
): Promise<InvoiceLeaderboardEntry[]> {
  const res = await fetch(
    `${API_BASE}/analytics/invoices/leaderboard?metric=${encodeURIComponent(metric)}`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice leaderboard");
  return res.json();
}

// ---------------------------------------------------------------------------
// Underwriting cover (#587)
// ---------------------------------------------------------------------------

/** On-chain cover state for one invoice, as read by the contract service. */
export interface InvoiceCover {
  invoice_id: string;
  /** Total XLM staked by underwriters against this invoice. */
  staked: number;
  /** Maximum cover the invoice accepts (the cap). */
  max_cover: number;
  /** Cover still available to stake: `max_cover - staked`, never negative. */
  remaining_capacity: number;
  /** Annualised premium paid to underwriters, as a percentage (e.g. 4.5). */
  premium_rate: number;
  /** Cover consumed to absorb a default; 0 unless the invoice defaulted. */
  loss_absorbed: number;
  /** The requesting wallet's own stake, when a wallet was supplied. */
  user_stake: number;
  /** Whether the requesting wallet has already released its stake. */
  user_released: boolean;
}

export type UnderwritingPositionStatus =
  | "active"
  | "claimable"
  | "released"
  | "absorbed";

export interface UnderwritingPosition {
  invoice_id: string;
  invoice_title: string;
  staked: number;
  premium_rate: number;
  premium_earned: number;
  loss_absorbed: number;
  status: UnderwritingPositionStatus;
}

function finiteOr(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeInvoiceCover(
  input: unknown,
  invoiceId: string,
): InvoiceCover {
  const raw = asRecord(input);
  const staked = Math.max(0, numberField(raw, ["staked", "staked_amount"]));
  const maxCover = Math.max(0, numberField(raw, ["max_cover", "cover_cap"]));
  const remainingCapacity = nullableNumberField(raw, ["remaining_capacity"]);
  const remaining =
    remainingCapacity !== null
      ? Math.max(0, remainingCapacity)
      : Math.max(0, maxCover - staked);
  return {
    invoice_id: stringField(raw, ["invoice_id"], invoiceId),
    staked,
    max_cover: maxCover,
    remaining_capacity: remaining,
    premium_rate: Math.max(0, numberField(raw, ["premium_rate"])),
    loss_absorbed: Math.max(0, numberField(raw, ["loss_absorbed"])),
    user_stake: Math.max(0, numberField(raw, ["user_stake"])),
    user_released: booleanField(raw, ["user_released"]),
  };
}

export async function fetchInvoiceCover(
  invoiceId: string,
  wallet?: string | null,
): Promise<InvoiceCover> {
  const query = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/underwriting${query}`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice cover");
  return normalizeInvoiceCover(await res.json(), invoiceId);
}

export async function stakeInvoiceCover(
  invoiceId: string,
  wallet: string,
  amount: number,
  token?: string,
): Promise<{ tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/underwriting/stake`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ wallet, amount }),
    },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to stake cover"));
  return res.json().catch(() => ({}));
}

export async function releaseInvoiceCover(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/underwriting/release`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ wallet }),
    },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to release stake"));
  return res.json().catch(() => ({}));
}

export async function fetchUnderwritingPositions(
  wallet: string,
): Promise<UnderwritingPosition[]> {
  const res = await fetch(
    `${API_BASE}/underwriting/positions?wallet=${encodeURIComponent(wallet)}`,
  );
  if (!res.ok) throw new Error("Failed to fetch underwriting positions");
  const raw: unknown = await res.json();
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : arrayField(asRecord(raw), ["positions"]);
  return rows.map((entry) => {
    const row = asRecord(entry);
    const invoiceId = stringField(row, ["invoice_id"]);
    return {
      invoice_id: invoiceId,
      invoice_title: stringField(row, ["invoice_title"], invoiceId),
      staked: numberField(row, ["staked"]),
      premium_rate: numberField(row, ["premium_rate"]),
      premium_earned: numberField(row, ["premium_earned"]),
      loss_absorbed: numberField(row, ["loss_absorbed"]),
      status: enumField(
        row,
        ["status"],
        ["active", "claimable", "released", "absorbed"] as const,
        "active",
      ),
    };
  });
}

// ---------------------------------------------------------------------------
// Operator approvals for delegated payout claims (#591)
// ---------------------------------------------------------------------------

export interface PayoutOperator {
  address: string;
  /** ISO timestamp after which the operator can no longer claim. */
  expires_at: string;
  approved_at?: string | null;
}

export async function fetchOperators(
  wallet: string,
  token?: string,
): Promise<PayoutOperator[]> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/operators`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch operators");
  const raw: unknown = await res.json();
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : arrayField(asRecord(raw), ["operators"]);
  return rows.map((entry) => {
    const row = asRecord(entry);
    return {
      address: stringField(row, ["address", "operator"]),
      expires_at: stringField(row, ["expires_at"]),
      approved_at: nullableStringField(row, ["approved_at"]),
    };
  });
}

export async function approveOperator(
  wallet: string,
  operator: string,
  expiresAt: string,
  token?: string,
): Promise<PayoutOperator> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/operators`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ operator, expires_at: expiresAt }),
    },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to approve operator"));
  const raw = await res.json().catch(() => ({}));
  return {
    address: String(raw?.address ?? operator),
    expires_at: String(raw?.expires_at ?? expiresAt),
    approved_at: raw?.approved_at ?? new Date().toISOString(),
  };
}

export async function revokeOperator(
  wallet: string,
  operator: string,
  token?: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/operators/${encodeURIComponent(operator)}`,
    { method: "DELETE", headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to revoke operator"));
}

// ---------------------------------------------------------------------------
// Protocol escape hatch (#592)
// ---------------------------------------------------------------------------

export interface EscapeStatus {
  paused: boolean;
  /** When the current pause began; null while the protocol is running. */
  paused_at: string | null;
  /** When escape withdrawals open; null when not paused. */
  escape_available_at: string | null;
  escape_enabled: boolean;
}

export interface EscapePosition {
  invoice_id: string;
  invoice_title: string;
  committed: number;
  /** Pro-rata principal recoverable, straight from the contract preview. */
  recoverable: number;
  withdrawn: boolean;
  withdrawn_at?: string | null;
  tx_hash?: string | null;
}

export async function fetchEscapeStatus(): Promise<EscapeStatus> {
  const res = await fetch(`${API_BASE}/protocol/escape`);
  if (!res.ok) throw new Error("Failed to fetch escape status");
  const raw = await res.json();
  const pausedAt: string | null = raw?.paused_at ?? null;
  let availableAt: string | null = raw?.escape_available_at ?? null;
  // Older responses carry the delay instead of the absolute opening time.
  if (!availableAt && pausedAt && raw?.escape_delay_seconds != null) {
    availableAt = new Date(
      new Date(pausedAt).getTime() + finiteOr(raw.escape_delay_seconds) * 1000,
    ).toISOString();
  }
  return {
    paused: Boolean(raw?.paused),
    paused_at: pausedAt,
    escape_available_at: availableAt,
    escape_enabled: Boolean(raw?.escape_enabled),
  };
}

export async function fetchEscapePositions(wallet: string): Promise<EscapePosition[]> {
  const res = await fetch(
    `${API_BASE}/protocol/escape/positions?wallet=${encodeURIComponent(wallet)}`,
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to fetch escape positions"));
  const raw: unknown = await res.json();
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : arrayField(asRecord(raw), ["positions"]);
  return rows.map((entry) => {
    const row = asRecord(entry);
    const invoiceId = stringField(row, ["invoice_id"]);
    return {
      invoice_id: invoiceId,
      invoice_title: stringField(row, ["invoice_title"], invoiceId),
      committed: numberField(row, ["committed"]),
      recoverable: numberField(row, ["recoverable", "preview_amount"]),
      withdrawn: booleanField(row, ["withdrawn"]),
      withdrawn_at: nullableStringField(row, ["withdrawn_at"]),
      tx_hash: nullableStringField(row, ["tx_hash"]),
    };
  });
}

export async function submitEscapeWithdraw(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string; amount?: number }> {
  const res = await fetch(`${API_BASE}/protocol/escape/withdraw`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ invoice_id: invoiceId, wallet }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, "Escape withdrawal failed"));
  return res.json().catch(() => ({}));
}

// ---------------------------------------------------------------------------
// Early exit fee preview (#593)
// ---------------------------------------------------------------------------

export type ExitFeeTrend = "rising" | "falling" | "flat";

export interface ExitPreview {
  invoice_id: string;
  commitment: number;
  /** Fee as a percentage of the commitment (e.g. 1.5 = 1.5%). */
  fee_percent: number;
  fee_amount: number;
  net_refund: number;
  /** True when the invoice missed minimum funding and the fee is waived. */
  fee_waived: boolean;
  trend: ExitFeeTrend;
  /** Fee percentage that applies after `next_change_at`. */
  next_fee_percent: number | null;
  next_change_at: string | null;
}

/** Stroop precision: Stellar amounts carry 7 decimal places. */
function roundStroops(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

/**
 * Normalises the contract preview so the breakdown always adds up: the fee is
 * clamped to the commitment and the refund is derived from it, never read
 * independently, so `net_refund + fee_amount === commitment` holds.
 */
export function normalizeExitPreview(
  input: unknown,
  invoiceId: string,
): ExitPreview {
  const raw = asRecord(input);
  const commitment = Math.max(0, numberField(raw, ["commitment"]));
  const waived = booleanField(raw, ["fee_waived"]);
  const feeBps = nullableNumberField(raw, ["fee_bps"]);
  const feePercent = waived
    ? 0
    : feeBps !== null
      ? feeBps / 100
      : Math.max(0, numberField(raw, ["fee_percent"]));
  const feeAmountValue = nullableNumberField(raw, ["fee_amount"]);
  const feeAmount = waived
    ? 0
    : roundStroops(
        Math.min(
          commitment,
          Math.max(
            0,
            feeAmountValue !== null
              ? feeAmountValue
              : (commitment * feePercent) / 100,
          ),
        ),
      );
  const nextFeeBps = nullableNumberField(raw, ["next_fee_bps"]);
  const nextPercent =
    nextFeeBps !== null
      ? nextFeeBps / 100
      : nullableNumberField(raw, ["next_fee_percent"]);
  let trend: ExitFeeTrend = "flat";
  if (nextPercent != null && !waived) {
    if (nextPercent > feePercent) trend = "rising";
    else if (nextPercent < feePercent) trend = "falling";
  }
  return {
    invoice_id: stringField(raw, ["invoice_id"], invoiceId),
    commitment,
    fee_percent: feePercent,
    fee_amount: feeAmount,
    net_refund: roundStroops(commitment - feeAmount),
    fee_waived: waived,
    trend,
    next_fee_percent: waived ? null : nextPercent,
    next_change_at: waived
      ? null
      : nullableStringField(raw, ["next_change_at"]),
  };
}

export async function fetchExitPreview(
  invoiceId: string,
  wallet: string,
): Promise<ExitPreview> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/exit-preview?wallet=${encodeURIComponent(wallet)}`,
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Could not load the exit fee preview"));
  return normalizeExitPreview(await res.json(), invoiceId);
}

export async function withdrawCommitment(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string; refund?: number }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/withdraw-commitment`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ wallet }),
    },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Withdrawal failed"));
  return res.json().catch(() => ({}));
}

/* ─── V1 finance surfaces (#594, #595, #596) ────────────────────────────────
 *
 * The backend routes below are part of the documented frontend contract in
 * docs/FRONTEND_V1_SURFACES.md. Until they ship, callers receive a rejected
 * promise and render the documented unavailable state rather than fake data.
 */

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

export async function fetchIssuerTier(
  address: string,
): Promise<import("@/lib/issuers").IssuerTierStatus | null> {
  const res = await fetch(`${API_BASE}/issuers/${encodeURIComponent(address)}/tier`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch issuer tier");
  const raw = await res.json();

  const {
    ISSUER_TIER_CONFIGS,
    getNextIssuerTier,
    normalizeIssuerTierName,
  } = await import("@/lib/issuers");

  const tier = normalizeIssuerTierName(raw?.tier);
  const config = ISSUER_TIER_CONFIGS[tier];
  const limitsRaw = raw?.limits ?? raw ?? {};
  const historyRaw = raw?.history ?? raw ?? {};

  const nextTier = getNextIssuerTier(tier);
  const nextRaw = raw?.next_tier_requirements ?? raw?.nextTierRequirements;
  const next_tier_requirements = nextTier
    ? {
        next_tier: nextRaw?.next_tier
          ? normalizeIssuerTierName(nextRaw.next_tier)
          : nextTier,
        required_settled_count: Number(
          nextRaw?.required_settled_count ??
            nextRaw?.requiredSettledCount ??
            ISSUER_TIER_CONFIGS[nextTier].min_settled_count,
        ),
        max_allowed_late_count: Number(
          nextRaw?.max_allowed_late_count ??
            nextRaw?.maxAllowedLateCount ??
            ISSUER_TIER_CONFIGS[nextTier].max_late_count,
        ),
      }
    : null;

  const demotionRaw = raw?.demotion;
  const demotion =
    demotionRaw && (demotionRaw.demoted || demotionRaw.reason)
      ? {
          demoted: Boolean(demotionRaw.demoted ?? true),
          previous_tier: demotionRaw.previous_tier
            ? normalizeIssuerTierName(demotionRaw.previous_tier)
            : null,
          reason: String(
            demotionRaw.reason ?? "Demoted due to an invoice default.",
          ),
          demoted_at: demotionRaw.demoted_at ?? demotionRaw.demotedAt ?? null,
        }
      : raw?.demoted || raw?.demotion_reason
        ? {
            demoted: true,
            previous_tier: raw?.previous_tier
              ? normalizeIssuerTierName(raw.previous_tier)
              : null,
            reason: String(
              raw.demotion_reason ?? "Demoted due to an invoice default.",
            ),
            demoted_at: raw?.demoted_at ?? null,
          }
        : null;

  return {
    address: String(raw?.address ?? raw?.wallet ?? address),
    tier,
    limits: {
      max_invoice_value: Number(
        limitsRaw.max_invoice_value ??
          limitsRaw.maxInvoiceValue ??
          config.max_invoice_value,
      ),
      max_open_exposure: Number(
        limitsRaw.max_open_exposure ??
          limitsRaw.maxOpenExposure ??
          config.max_open_exposure,
      ),
      current_open_exposure: Number(
        limitsRaw.current_open_exposure ??
          limitsRaw.currentOpenExposure ??
          limitsRaw.open_exposure ??
          0,
      ),
    },
    history: {
      settled_count: Number(
        historyRaw.settled_count ?? historyRaw.settledCount ?? 0,
      ),
      late_count: Number(historyRaw.late_count ?? historyRaw.lateCount ?? 0),
      defaulted_count: Number(
        historyRaw.defaulted_count ?? historyRaw.defaultedCount ?? 0,
      ),
    },
    next_tier_requirements,
    demotion,
  };
}
