/** Domain API client: issuers (#864). */

import { ApiNotFoundError, apiClient, isNotFound } from "./shared";
import type { IssuerProfile } from "@/lib/issuers";
import type { IssuerPayoutStatus } from "./payouts";
import type { Invoice } from "./schemas";
export type { IssuerProfile };

export interface IssuerCreditScore {
  tier: "C" | "B" | "A" | "AA" | "AAA";
  score: number;
  factors: Record<string, number>;
}

export async function fetchIssuerCreditScore(
  wallet: string,
  signal?: AbortSignal,
): Promise<IssuerCreditScore | null> {
  try {
    return await apiClient.get<IssuerCreditScore>(
      `/issuers/${encodeURIComponent(wallet)}/credit-score`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export interface DynamicYieldResponse {
  current_rate: number;
  base_rate: number;
  settlement_count: number;
  adjustment_history: { rate: number; effective_at: string; reason?: string }[];
}

export async function fetchDynamicYield(
  wallet: string,
  signal?: AbortSignal,
): Promise<DynamicYieldResponse | null> {
  try {
    return await apiClient.get<DynamicYieldResponse>(
      `/issuers/${encodeURIComponent(wallet)}/dynamic-yield`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/** Fetches a public issuer profile, including its full invoice history. */
export async function fetchIssuerProfile(
  id: string,
  signal?: AbortSignal,
): Promise<IssuerProfile> {
  try {
    return await apiClient.get<IssuerProfile>(
      `/issuers/${encodeURIComponent(id)}`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) throw new ApiNotFoundError("Issuer not found");
    throw error;
  }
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

export async function fetchSellerDashboard(
  signal?: AbortSignal,
): Promise<SellerDashboardData> {
  return apiClient.get(`/seller/analytics`, { signal });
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
  signal?: AbortSignal,
): Promise<IssuerReputation> {
  try {
    const raw = await apiClient.get<{ wallet?: string; score?: unknown; history?: unknown[] }>(
      `/issuers/${encodeURIComponent(wallet)}/reputation`,
      { signal },
    );
    return {
      wallet: raw.wallet ?? wallet,
      score: typeof raw.score === "number" ? raw.score : null,
      history: Array.isArray(raw.history) ? raw.history : [],
    };
  } catch (error) {
    if (isNotFound(error)) return { wallet, score: null, history: [] };
    throw error;
  }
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
  signal?: AbortSignal,
): Promise<ReserveObligationRecord[]> {
  const json = await apiClient.get<
    ReserveObligationRecord[] | { obligations?: ReserveObligationRecord[] }
  >(`/issuers/${encodeURIComponent(issuerId)}/reserve/obligations`, { signal });
  return Array.isArray(json) ? json : (json.obligations ?? []);
}

export async function fetchScheduledContributions(
  issuerId: string,
  signal?: AbortSignal,
): Promise<ScheduledContributionRecord[]> {
  const json = await apiClient.get<
    ScheduledContributionRecord[] | { contributions?: ScheduledContributionRecord[] }
  >(`/issuers/${encodeURIComponent(issuerId)}/reserve/contributions`, { signal });
  return Array.isArray(json) ? json : (json.contributions ?? []);
}

export async function saveScheduledContribution(
  issuerId: string,
  input: Omit<ScheduledContributionRecord, "id">,
): Promise<ScheduledContributionRecord> {
  return apiClient.post<ScheduledContributionRecord>(
    `/issuers/${encodeURIComponent(issuerId)}/reserve/contributions`,
    input,
  );
}

export async function deleteScheduledContribution(
  issuerId: string,
  id: string,
): Promise<void> {
  await apiClient.delete<void>(
    `/issuers/${encodeURIComponent(issuerId)}/reserve/contributions/${encodeURIComponent(id)}`,
    { parseAs: "void" },
  );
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

export async function fetchSellerTaxProfile(
  signal?: AbortSignal,
): Promise<SellerTaxProfile | null> {
  try {
    const res = await apiClient.get<SellerTaxProfile | undefined>(
      "/seller/tax-profile",
      { signal },
    );
    if (!res || (typeof res === "object" && Object.keys(res).length === 0)) return null;
    return res;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function saveSellerTaxProfile(input: {
  entityType: string; taxId: string; jurisdiction: string; residenceCountry: string;
}): Promise<SellerTaxProfile> {
  return apiClient.put<SellerTaxProfile>("/seller/tax-profile", input);
}

export async function fetchCreatorProfile(
  wallet: string,
  cursor?: string,
  signal?: AbortSignal,
): Promise<CreatorProfileResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const raw = await apiClient.get<unknown>(`/creators/${wallet}?${params}`, {
    signal,
  });
  return normalizeCreatorProfile(raw);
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

function normalizeCreatorProfile(raw: any): CreatorProfileResponse {
  return {
    wallet: raw.wallet ?? raw.address ?? "",
    display_name: raw.display_name ?? raw.displayName ?? null,
    joined_at: raw.joined_at ?? raw.joinedAt ?? raw.created_at ?? "",
    kyc_verified: Boolean(raw.kyc_verified ?? raw.kycVerified),
    stats: {
      total_invoices: raw.stats?.total_invoices ?? raw.total_invoices ?? 0,
      total_funded: raw.stats?.total_funded ?? raw.total_funded ?? 0,
      settlement_success_rate:
        raw.stats?.settlement_success_rate ?? raw.settlement_success_rate ?? 0,
    },
    invoices: raw.invoices ?? [],
    has_more: Boolean(raw.has_more),
    next_cursor: raw.next_cursor ?? null,
  };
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
  signal?: AbortSignal,
): Promise<IssuerBlacklistStatus> {
  try {
    const raw = await apiClient.get<{
      is_blacklisted?: unknown;
      isBlacklisted?: unknown;
      reason?: string | null;
      blacklisted_at?: string | null;
      blacklistedAt?: string | null;
    }>(`/issuers/${encodeURIComponent(wallet)}/blacklist`, { signal });
    return {
      is_blacklisted: Boolean(raw.is_blacklisted ?? raw.isBlacklisted),
      reason: raw.reason ?? null,
      blacklisted_at: raw.blacklisted_at ?? raw.blacklistedAt ?? null,
    };
  } catch (error) {
    if (isNotFound(error)) {
      return { is_blacklisted: false, reason: null, blacklisted_at: null };
    }
    throw error;
  }
}

export async function fetchIssuerTier(
  address: string,
  signal?: AbortSignal,
): Promise<import("@/lib/issuers").IssuerTierStatus | null> {
  let raw: Record<string, any>;
  try {
    raw = await apiClient.get<Record<string, any>>(
      `/issuers/${encodeURIComponent(address)}/tier`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }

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
