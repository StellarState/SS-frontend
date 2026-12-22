import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, firstDefined, isRecord, nullableNumberField, nullableStringField, numberField, stringField } from "@/lib/unknown";
import { toFiniteNumberOrNull } from "./errors";
import { ANNOUNCEMENT_CATEGORIES, INVOICE_LEADERBOARD_METRICS } from "./invoices";
import type { Syndicate } from "./syndicate";
import type { Invoice } from "./types";
import type { InvoiceRiskType } from "./wallet";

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

export async function fetchLeaderboard(): Promise<LeaderboardInvestor[]> {
  const res = await fetch(`${API_BASE}/leaderboard`);
  if (!res.ok) throw new Error("Failed to fetch leaderboard");
  const payload = await res.json();
  const list = Array.isArray(payload) ? payload : (payload.investors ?? []);
  return list.map(normalizeLeaderboardInvestor);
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

export interface LeaderboardInvestor {
  address: string;
  total_committed: number;
  invoice_count: number;
}

export type PriceHistoryRangeParam = "7d" | "30d" | "all";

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
