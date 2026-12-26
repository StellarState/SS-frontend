import { stringFrom } from "@/lib/unknown";
import type { KycTier } from "@/lib/kycTier";
import type { IssuerProfile } from "@/lib/issuers";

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
    score: number;
    breakdown: {
      seller_history: number;
      invoice_age: number;
      amount: number;
      sector: number;
    };
  };
}

export interface InvoicesResponse {
  invoices: Invoice[];
  has_more: boolean;
  next_cursor: string | null;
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

export type AccreditationTier = "unaccredited" | "accredited" | "qualified";

export function getReputationTier(score: number): ReputationTier {
  if (score >= 800) return "Verified";
  if (score >= 500) return "Trusted";
  return "New";
}

export interface ProtocolStatus {
  min_investment: number;
  [key: string]: unknown;
}

export type ReputationTier = "Verified" | "Trusted" | "New";

export const INVOICE_STATUSES: Invoice["status"][] = [
  "draft",
  "pending",
  "open",
  "funded",
  "settled",
  "rejected",
  "defaulted",
  "cancelled",
];

export const REPUTATION_TIERS: ReputationTier[] = ["Verified", "Trusted", "New"];

export function normalizeAccreditationTier(input: unknown): AccreditationTier {
  const v = stringFrom(input).toLowerCase();
  const known = ACCREDITATION_TIERS.find((option) => option === v);
  if (known) return known;
  if (v === "none" || v === "basic") return "unaccredited";
  if (v === "standard" || v === "verified") return "accredited";
  if (v === "institutional" || v === "sophisticated") return "qualified";
  return "unaccredited";
}

const ACCREDITATION_TIERS: AccreditationTier[] = [
  "unaccredited",
  "accredited",
  "qualified",
];
