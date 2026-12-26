import { API_BASE, authHeaders } from "./shared";
import type { IssuerProfile } from "@/lib/issuers";
import { asRecord, enumField, numberField, optionalStringField, stringField } from "@/lib/unknown";
import type { IssuerReputationEvent } from "./account";
import { ApiNotFoundError } from "./errors";
import type { ReserveObligationRecord } from "./investments";
import type { IssuerBlacklistStatus } from "./syndicate";
import type { Invoice } from "./types";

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

/** Fetches a public issuer profile, including its full invoice history. */
export async function fetchIssuerProfile(id: string): Promise<IssuerProfile> {
  const res = await fetch(`${API_BASE}/issuers/${encodeURIComponent(id)}`);
  if (res.status === 404) throw new ApiNotFoundError("Issuer not found");
  if (!res.ok) throw new Error("Failed to fetch issuer profile");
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

export interface IssuerEarningsResponse {
  summary: IssuerEarningsSummary;
  invoices: IssuerInvoiceEarning[];
  has_more: boolean;
  next_cursor: string | null;
}

export type IssuerPayoutStatus = "pending" | "paid" | "processing";

export interface IssuerEarningsSummary {
  gross_proceeds: number;
  platform_fee: number;
  net_payout: number;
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
