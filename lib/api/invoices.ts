/** Domain API client: invoices (#864). */

import { ApiNotFoundError, apiClient, isNotFound } from "./shared";
import type { NettingInvoice } from "@/lib/analytics/netting";
import type { AccreditationTier } from "./kyc";
import type { IpfsUploadResult } from "./protocol";
import { InvoiceDetailSchema, InvoicesResponseSchema, type Invoice, type InvoiceDetail, type InvoicesResponse, type SectorBenchmark } from "./schemas";
import { validateApiResponse } from "./validation";
export type { Invoice, InvoiceDetail, InvoicesResponse, SectorBenchmark };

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
  const data = await apiClient.get<unknown>(`/invoices?${params}`, { signal });
  return validateApiResponse(InvoicesResponseSchema, data, "/invoices");
}

export async function fetchInvoiceDetail(
  id: string,
  signal?: AbortSignal,
): Promise<InvoiceDetail> {
  try {
    const data = await apiClient.get<unknown>(`/invoices/${id}`, { signal });
    return validateApiResponse(InvoiceDetailSchema, data, `/invoices/${id}`);
  } catch (error) {
    if (isNotFound(error)) throw new ApiNotFoundError("Invoice not found");
    throw error;
  }
}

/** Submits the `watch` registry call for the connected wallet. */
export async function watchInvoiceOnRegistry(
  address: string,
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/watchlist`, { address, invoice_id: invoiceId }, { token: token });
}

/** Submits the `unwatch` registry call for the connected wallet. */
export async function unwatchInvoiceOnRegistry(
  address: string,
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const params = new URLSearchParams({ address });
  return apiClient.delete<{ success: boolean }>(
    `/watchlist/${encodeURIComponent(invoiceId)}?${params.toString()}`,
    { token },
  );
}

export async function uploadDocument(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  return apiClient.post<{ url: string }>("/upload", formData);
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
  return apiClient.post(`/invoices`, input, { token: token });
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
  return apiClient.patch(`/invoices/${encodeURIComponent(invoiceId)}`, input, { token: token });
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
  signal?: AbortSignal,): Promise<InvoiceReturnsResponse> {
  return apiClient.get(`/invoices/${invoiceId}/returns`, { signal });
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
  signal?: AbortSignal,): Promise<InterimPaymentsResponse> {
  return apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/interim-payments`, { signal });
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
  signal?: AbortSignal,): Promise<InvoiceRiskStatus> {
  return apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/risk-status`, { signal });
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
  signal?: AbortSignal,): Promise<InvoiceBenchmark> {
  return apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/benchmark`, { signal });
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
  signal?: AbortSignal,
): Promise<InvoiceNav | null> {
  try {
    const payload = await apiClient.get<any>(
      `/invoices/${encodeURIComponent(invoiceId)}/nav`,
      { signal },
    );
    return normalizeInvoiceNav(payload, invoiceId);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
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
  signal?: AbortSignal,
): Promise<InvoiceReportStatus> {
  const params = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  return apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/report-status${params}`, { signal });
}

export async function submitInvoiceReport(
  invoiceId: string,
  input: { reason: InvoiceReportReason; evidence_hash: string; wallet: string },
  token?: string,
): Promise<{ report_id: string; transaction_hash?: string }> {
  return apiClient.post<{ report_id: string; transaction_hash?: string }>(
    `/invoices/${encodeURIComponent(invoiceId)}/reports`,
    input,
    { token },
  );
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
  signal?: AbortSignal,
): Promise<InvoiceReport[]> {
  const data = await apiClient.get<MyReportsResponse>("/my-reports", {
    token,
    signal,
  });
  return data.reports;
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
  signal?: AbortSignal,
): Promise<InvoiceAnnouncementsResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  return apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/announcements?${params}`, { signal });
}

export async function deleteDraftInvoice(
  id: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.delete<{ success: boolean }>(`/invoices/${id}`, {
    token: token,
  });
}

export async function fetchInvoiceDemandMetrics(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceDemandMetrics> {
  const payload = await apiClient.get<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/demand-metrics`,
    { signal },
  );
  return normalizeInvoiceDemandMetrics(payload, invoiceId);
}

export async function fetchInvoiceFundingProgress(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceFundingProgress> {
  const payload = await apiClient.get<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/funding-progress`,
    { signal },
  );
  return normalizeInvoiceFundingProgress(payload, invoiceId);
}

export async function fetchInvoicePriceHistory(
  invoiceId: string,
  range: PriceHistoryRangeParam = "all",
  signal?: AbortSignal,
): Promise<InvoicePriceHistory> {
  const payload = await apiClient.get<any>(
    `/marketplace/invoices/${invoiceId}/price-history?range=${range}`,
    { signal },
  );
  return normalizeInvoicePriceHistory(payload, invoiceId);
}

export async function fetchInvoiceProtection(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceProtectionInfo> {
  const payload = await apiClient.get<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/protection`,
    { signal },
  );
  return normalizeProtectionInfo(payload, invoiceId);
}

export async function fetchInvoiceRating(
  invoiceId: string,
  walletAddress?: string | null,
  signal?: AbortSignal,
): Promise<InvoiceRatingSummary> {
  const query = walletAddress
    ? `?wallet=${encodeURIComponent(walletAddress)}`
    : "";
  const payload = await apiClient.get<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/rating${query}`,
    { signal },
  );
  return normalizeInvoiceRating(payload, invoiceId);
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

export function isAccreditedForInvoice(
  tier: AccreditationTier,
  faceValue: number,
  threshold: number,
): boolean {
  if (faceValue < threshold) return true;
  return tier === "accredited" || tier === "qualified";
}

export type PriceHistoryRangeParam = "7d" | "30d" | "all";

export async function submitDraftInvoice(
  id: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/invoices/${id}/submit`, undefined, { token: token });
}

export async function submitInvoiceRating(
  invoiceId: string,
  rating: number,
  walletAddress?: string,
  token?: string,
): Promise<InvoiceRatingSummary> {
  const payload = await apiClient.post<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/rating`,
    { rating, wallet: walletAddress },
    { token },
  );
  return normalizeInvoiceRating(payload, invoiceId);
}

export async function transferInvoicePosition(
  invoiceId: string,
  buyer: string,
  salePriceXlm: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/invoices/${invoiceId}/transfer-position`, {
        buyer,
        sale_price: salePriceXlm,
        wallet: walletAddress,
      }, { token: token });
}

export async function uploadDocumentToIpfs(
  file: File,
  token?: string,
): Promise<IpfsUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  return apiClient.post<IpfsUploadResult>("/ipfs/upload", formData, { token });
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
  const payload = await apiClient.post<any>("/invoices/extract", formData, {
    token,
  });
  return { jobId: String(payload.jobId ?? payload.job_id ?? "") };
}

export async function fetchInvoiceExtraction(
  jobId: string,
  token?: string,
  signal?: AbortSignal,
): Promise<InvoiceExtractionStatus> {
  const payload = await apiClient.get<any>(`/invoices/extract/${encodeURIComponent(jobId)}`, { token: token, signal });
  return {
    status: payload.status === "completed" ? "completed" : payload.status === "failed" ? "failed" : "processing",
    fields: payload.fields,
    error: payload.error,
  };
}

function normalizeInvoiceDemandMetrics(
  raw: any,
  invoiceId: string,
): InvoiceDemandMetrics {
  return {
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? invoiceId,
    investor_count: Number(raw.investor_count ?? raw.investorCount ?? 0),
    raised_last_24h: Number(
      raw.raised_last_24h ?? raw.raisedLast24h ?? raw.last_24h ?? 0,
    ),
    raised: Number(raw.raised ?? raw.funded ?? 0),
    target: Number(raw.target ?? raw.amount ?? raw.face_value ?? 0),
    funded_at: raw.funded_at ?? raw.fundedAt ?? null,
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
function normalizeInvoiceNav(raw: any, invoiceId: string): InvoiceNav | null {
  if (!raw || typeof raw !== "object") return null;

  const nav = toFiniteNumberOrNull(
    raw.nav_per_fraction ??
      raw.navPerFraction ??
      raw.nav ??
      raw.fair_value ??
      raw.fairValue,
  );
  const price = toFiniteNumberOrNull(
    raw.current_price ??
      raw.currentPrice ??
      raw.price ??
      raw.fraction_price ??
      raw.fractionPrice,
  );
  if (nav === null && price === null) return null;

  const computedAt =
    raw.computed_at ??
    raw.computedAt ??
    raw.as_of ??
    raw.asOf ??
    raw.updated_at ??
    raw.updatedAt;

  return {
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? invoiceId,
    nav_per_fraction: nav,
    current_price: price,
    computed_at: computedAt ? String(computedAt) : null,
  };
}

function normalizeInvoiceFundingProgress(
  raw: any,
  invoiceId: string,
): InvoiceFundingProgress {
  const target = Number(raw.target ?? raw.amount ?? raw.face_value ?? 0);
  const raised = Number(raw.raised ?? raw.funded ?? raw.raised_amount ?? 0);
  return {
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? invoiceId,
    raised,
    target,
    investor_count: Number(raw.investor_count ?? raw.investorCount ?? 0),
    is_fully_funded:
      typeof raw.is_fully_funded === "boolean"
        ? raw.is_fully_funded
        : target > 0 && raised >= target,
  };
}

function normalizeInvoicePriceHistory(
  raw: any,
  invoiceId: string,
): InvoicePriceHistory {
  const list = Array.isArray(raw) ? raw : (raw?.history ?? raw?.points ?? []);
  const rawCurrent = raw?.current_ask_price ?? raw?.currentAskPrice;
  return {
    invoice_id: String(raw?.invoice_id ?? raw?.invoiceId ?? invoiceId),
    current_ask_price:
      rawCurrent !== undefined && rawCurrent !== null
        ? Number(rawCurrent)
        : null,
    history: (Array.isArray(list) ? list : []).map(
      normalizeInvoicePriceHistoryPoint,
    ),
  };
}

function normalizeProtectionInfo(
  raw: any,
  invoiceId: string,
): InvoiceProtectionInfo {
  return {
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? invoiceId,
    sell_tax_percentage: Number(
      raw.sell_tax_percentage ?? raw.sellTaxPercentage ?? raw.sell_tax ?? 0,
    ),
    buyback_pool_balance: Number(
      raw.buyback_pool_balance ??
        raw.buybackPoolBalance ??
        raw.buyback_pool ??
        0,
    ),
  };
}

function normalizeInvoiceRating(
  raw: any,
  invoiceId: string,
): InvoiceRatingSummary {
  return {
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? invoiceId,
    average_rating: Number(
      raw.average_rating ?? raw.averageRating ?? raw.average ?? 0,
    ),
    rating_count: Number(raw.rating_count ?? raw.ratingCount ?? raw.count ?? 0),
    user_rating:
      raw.user_rating !== undefined && raw.user_rating !== null
        ? Number(raw.user_rating)
        : raw.userRating !== undefined && raw.userRating !== null
          ? Number(raw.userRating)
          : null,
    distribution: normalizeRatingDistribution(
      raw.distribution ?? raw.star_distribution,
    ),
  };
}

function normalizeRatingDistribution(
  raw: any,
): Record<1 | 2 | 3 | 4 | 5, number> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  return {
    1: Number(raw[1] ?? raw["1"] ?? 0),
    2: Number(raw[2] ?? raw["2"] ?? 0),
    3: Number(raw[3] ?? raw["3"] ?? 0),
    4: Number(raw[4] ?? raw["4"] ?? 0),
    5: Number(raw[5] ?? raw["5"] ?? 0),
  };
}

function normalizeInvoicePriceHistoryPoint(raw: any): InvoicePriceHistoryPoint {
  return {
    date: String(
      raw.date ?? raw.timestamp ?? raw.listed_at ?? raw.created_at ?? "",
    ),
    price: Number(raw.price ?? raw.ask_price ?? raw.askPrice ?? 0),
    quantity: Number(raw.quantity ?? raw.qty ?? 0),
  };
}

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
  signal?: AbortSignal,): Promise<ExtensionProposal | null> {
  try {
    return await apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/extension-proposal`, { signal });
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function proposeExtension(
  invoiceId: string,
  body: { proposed_maturity_date: string; reason: string },
  token?: string,
): Promise<ExtensionProposal> {
  return apiClient.post<ExtensionProposal>(
    `/invoices/${encodeURIComponent(invoiceId)}/extension-proposal`,
    body,
    { token },
  );
}

export async function voteOnExtension(
  proposalId: string,
  body: { wallet: string; support: boolean },
  token?: string,
): Promise<ExtensionProposal> {
  return apiClient.post<ExtensionProposal>(
    `/extension-proposals/${encodeURIComponent(proposalId)}/votes`,
    body,
    { token },
  );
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
  signal?: AbortSignal,
): Promise<InvoiceLeaderboardEntry[]> {
  return apiClient.get(`/analytics/invoices/leaderboard?metric=${encodeURIComponent(metric)}`, { signal });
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

export function normalizeInvoiceCover(raw: any, invoiceId: string): InvoiceCover {
  const staked = Math.max(0, finiteOr(raw?.staked ?? raw?.staked_amount));
  const maxCover = Math.max(0, finiteOr(raw?.max_cover ?? raw?.cover_cap));
  const remaining =
    raw?.remaining_capacity != null
      ? Math.max(0, finiteOr(raw.remaining_capacity))
      : Math.max(0, maxCover - staked);
  return {
    invoice_id: raw?.invoice_id ?? invoiceId,
    staked,
    max_cover: maxCover,
    remaining_capacity: remaining,
    premium_rate: Math.max(0, finiteOr(raw?.premium_rate)),
    loss_absorbed: Math.max(0, finiteOr(raw?.loss_absorbed)),
    user_stake: Math.max(0, finiteOr(raw?.user_stake)),
    user_released: Boolean(raw?.user_released),
  };
}

export async function fetchInvoiceCover(
  invoiceId: string,
  wallet?: string | null,
  signal?: AbortSignal,
): Promise<InvoiceCover> {
  const query = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  const payload = await apiClient.get<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/underwriting${query}`,
    { signal },
  );
  return normalizeInvoiceCover(payload, invoiceId);
}

export async function stakeInvoiceCover(
  invoiceId: string,
  wallet: string,
  amount: number,
  token?: string,
): Promise<{ tx_hash?: string }> {
  return apiClient.post<{ tx_hash?: string }>(
    `/invoices/${encodeURIComponent(invoiceId)}/underwriting/stake`,
    { wallet, amount },
    { token },
  );
}

export async function releaseInvoiceCover(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string }> {
  return apiClient.post<{ tx_hash?: string }>(
    `/invoices/${encodeURIComponent(invoiceId)}/underwriting/release`,
    { wallet },
    { token },
  );
}

export async function fetchUnderwritingPositions(
  wallet: string,
  signal?: AbortSignal,
): Promise<UnderwritingPosition[]> {
  const raw = await apiClient.get<any>(`/underwriting/positions?wallet=${encodeURIComponent(wallet)}`, { signal });
  const rows: any[] = Array.isArray(raw) ? raw : (raw?.positions ?? []);
  return rows.map((row) => ({
    invoice_id: String(row.invoice_id),
    invoice_title: row.invoice_title ?? String(row.invoice_id),
    staked: finiteOr(row.staked),
    premium_rate: finiteOr(row.premium_rate),
    premium_earned: finiteOr(row.premium_earned),
    loss_absorbed: finiteOr(row.loss_absorbed),
    status: (["active", "claimable", "released", "absorbed"].includes(row.status)
      ? row.status
      : "active") as UnderwritingPositionStatus,
  }));
}

/** Invoice candidates for a new netting proposal, including their investors. */
export async function fetchNettingInvoices(
  jwt?: string,
  signal?: AbortSignal,
): Promise<NettingInvoice[]> {
  return apiClient.get<NettingInvoice[]>("/issuer/netting/invoices", {
    token: jwt,
    signal,
  });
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

function normalizeInvoiceAssignment(raw: any, invoiceId: string): InvoiceAssignment {
  const consentsRaw = raw?.consents ?? {};
  const consents: InvoiceAssignmentConsents = {
    issuer: Boolean(consentsRaw.issuer ?? raw?.issuer_consented ?? raw?.issuerConsented ?? false),
    old_debtor: Boolean(
      consentsRaw.old_debtor ??
        consentsRaw.oldDebtor ??
        raw?.old_debtor_consented ??
        raw?.oldDebtorConsented ??
        false,
    ),
    new_debtor: Boolean(
      consentsRaw.new_debtor ??
        consentsRaw.newDebtor ??
        raw?.new_debtor_consented ??
        raw?.newDebtorConsented ??
        false,
    ),
  };

  const allConsented = consents.issuer && consents.old_debtor && consents.new_debtor;
  const proposed =
    raw?.proposed_new_debtor ?? raw?.proposedNewDebtor ?? raw?.new_debtor ?? null;
  const oldDebtor = String(raw?.old_debtor ?? raw?.oldDebtor ?? raw?.current_debtor ?? "");

  let status: InvoiceAssignmentStatus = (raw?.status ?? "none") as InvoiceAssignmentStatus;
  if (status === "pending" && allConsented && proposed) {
    status = "finalized";
  }

  const currentDebtor =
    status === "finalized" && proposed
      ? String(proposed)
      : String(raw?.current_debtor ?? raw?.currentDebtor ?? oldDebtor);

  return {
    invoice_id: String(raw?.invoice_id ?? raw?.invoiceId ?? invoiceId),
    status,
    issuer_address: String(raw?.issuer_address ?? raw?.issuerAddress ?? raw?.issuer ?? ""),
    current_debtor: currentDebtor,
    old_debtor: oldDebtor,
    proposed_new_debtor: proposed ? String(proposed) : null,
    consents,
    is_disputed: Boolean(raw?.is_disputed ?? raw?.isDisputed ?? false),
    is_settling: Boolean(raw?.is_settling ?? raw?.isSettling ?? false),
    blocked_reason: raw?.blocked_reason ?? raw?.blockedReason ?? null,
    updated_at: raw?.updated_at ?? raw?.updatedAt ?? null,
  };
}

export async function fetchInvoiceAssignment(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceAssignment | null> {
  try {
    const raw = await apiClient.get<any>(
      `/invoices/${encodeURIComponent(invoiceId)}/assignment`,
      { signal },
    );
    return normalizeInvoiceAssignment(raw, invoiceId);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function proposeInvoiceAssignment(
  invoiceId: string,
  body: { proposed_new_debtor: string; wallet: string },
): Promise<InvoiceAssignment> {
  const raw = await apiClient.post<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/assignment`,
    { method: "propose_assignment", ...body },
  );
  return normalizeInvoiceAssignment(raw, invoiceId);
}

export async function consentInvoiceAssignment(
  invoiceId: string,
  body: { party: InvoiceAssignmentParty; wallet: string },
): Promise<InvoiceAssignment> {
  const raw = await apiClient.post<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/assignment/consent`,
    { method: "consent_assignment", ...body },
  );
  return normalizeInvoiceAssignment(raw, invoiceId);
}

export async function cancelInvoiceAssignment(
  invoiceId: string,
  body: { wallet: string },
): Promise<InvoiceAssignment> {
  const raw = await apiClient.post<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/assignment/cancel`,
    { method: "cancel_assignment", ...body },
  );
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

function normalizeRestructureProposal(raw: any, invoiceId: string): RestructureProposal {
  const rawStatus = String(raw?.status ?? "active").toLowerCase();
  const status: RestructureProposalStatus =
    rawStatus === "executed"
      ? "executed"
      : rawStatus === "failed" || rawStatus === "rejected"
        ? "failed"
        : "active";

  return {
    id: String(raw?.id ?? raw?.proposal_id ?? `restructure-${invoiceId}`),
    invoice_id: String(raw?.invoice_id ?? raw?.invoiceId ?? invoiceId),
    haircut_percentage: Number(
      raw?.haircut_percentage ?? raw?.haircutPercentage ?? raw?.haircut ?? 0,
    ),
    new_due_date: String(
      raw?.new_due_date ?? raw?.newDueDate ?? raw?.proposed_due_date ?? "",
    ),
    total_principal: Number(
      raw?.total_principal ?? raw?.totalPrincipal ?? raw?.total_weight ?? 0,
    ),
    accepted_principal: Number(
      raw?.accepted_principal ?? raw?.acceptedPrincipal ?? raw?.votes_for ?? 0,
    ),
    rejected_principal: Number(
      raw?.rejected_principal ?? raw?.rejectedPrincipal ?? raw?.votes_against ?? 0,
    ),
    supermajority_threshold_pct: Number(
      raw?.supermajority_threshold_pct ??
        raw?.supermajorityThresholdPct ??
        raw?.supermajority_threshold ??
        raw?.threshold_pct ??
        66.67,
    ),
    ends_at: String(raw?.ends_at ?? raw?.endsAt ?? ""),
    status,
    voted_wallets:
      raw?.voted_wallets && typeof raw.voted_wallets === "object"
        ? raw.voted_wallets
        : undefined,
    user_vote: raw?.user_vote ?? raw?.userVote ?? null,
    reason: raw?.reason ?? null,
  };
}

export async function fetchRestructureProposal(
  invoiceId: string,
  wallet?: string | null,
  signal?: AbortSignal,
): Promise<RestructureProposal | null> {
  const query = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  try {
    const raw = await apiClient.get<any>(
      `/invoices/${encodeURIComponent(invoiceId)}/restructure-proposal${query}`,
      { signal },
    );
    return normalizeRestructureProposal(raw, invoiceId);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function voteOnRestructureProposal(
  invoiceId: string,
  body: {
    wallet: string;
    decision: RestructureVoteDecision;
    principal?: number;
  },
): Promise<RestructureProposal> {
  const raw = await apiClient.post<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/restructure-proposal/votes`,
    { method: "vote_restructure", ...body },
  );
  return normalizeRestructureProposal(raw, invoiceId);
}
