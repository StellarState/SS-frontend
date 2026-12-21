/** Domain API client: investments (#864). */

import { ApiError, apiClient, isNotFound } from "./shared";
import { idempotencyHeaders } from "@/lib/idempotency";
import { parseInvestError } from "@/lib/investCurrency";
import type { InvestmentPosition } from "@/lib/portfolio";
import type { PlatformActivityEventType, WalletActivityType } from "./account";
import { InvestInInvoiceResultSchema, PortfolioResponseSchema, PortfolioSummarySchema, type InvestInInvoiceResult, type PortfolioResponse, type PortfolioSummary } from "./schemas";
import { validateApiResponse } from "./validation";
export type { InvestInInvoiceResult, PortfolioResponse, PortfolioSummary };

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

export async function investInInvoice(
  invoiceId: string,
  amount: number,
  currency?: string,
  trancheType?: 1 | 2,
  options?: { idempotencyKey?: string },
): Promise<InvestInInvoiceResult> {
  try {
    const data = await apiClient.post<unknown>(
      `/invoices/${invoiceId}/invest`,
      {
        amount,
        ...(currency ? { currency } : {}),
        ...(trancheType ? { tranche_type: trancheType } : {}),
      },
      // One key per invest intent, reused on retry (#880, docs/IDEMPOTENCY.md).
      { headers: idempotencyHeaders(options?.idempotencyKey) },
    );
    return validateApiResponse(
      InvestInInvoiceResultSchema,
      data,
      `/invoices/${invoiceId}/invest`,
    );
  } catch (error) {
    if (currency && error instanceof ApiError && error.status > 0) {
      throw parseInvestError(error.details ?? null);
    }
    throw error;
  }
}

export async function fetchActivity(
  cursor?: string,
  type?: ActivityEventType,
  startDate?: string,
  endDate?: string,
  signal?: AbortSignal,
): Promise<ActivityResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (type) params.set("type", type);
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  return apiClient.get(`/activity?${params}`, { signal });
}

export async function fetchPortfolioSummary(
  signal?: AbortSignal,
): Promise<PortfolioSummary> {
  const data = await apiClient.get<unknown>("/portfolio/summary", { signal });
  return validateApiResponse(PortfolioSummarySchema, data, "/portfolio/summary");
}

export async function fetchRecentActivity(
  limit = 5,
  signal?: AbortSignal,
): Promise<ActivityEvent[]> {
  return apiClient.get(`/portfolio/recent-activity?limit=${limit}`, { signal });
}

export async function fetchUpcomingMaturities(
  limit = 3,
  signal?: AbortSignal,
): Promise<UpcomingMaturity[]> {
  return apiClient.get(`/portfolio/upcoming-maturities?limit=${limit}`, { signal });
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
  signal?: AbortSignal,
): Promise<WatchlistRegistryResponse> {
  const params = new URLSearchParams({ address });
  return apiClient.get(`/watchlist?${params.toString()}`, { token: token, signal });
}

export async function fetchPortfolio(
  signal?: AbortSignal,
): Promise<PortfolioResponse> {
  const data = await apiClient.get<unknown>("/investor/portfolio", { signal });
  return validateApiResponse(PortfolioResponseSchema, data, "/investor/portfolio");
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
  signal?: AbortSignal,): Promise<TransferRestrictionCheck> {
  const raw = await apiClient.get<any>(`/secondary-market/listings/${encodeURIComponent(listingId)}/transfer-check`, { signal });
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
  signal?: AbortSignal,): Promise<AutoInvestRuleResponse> {
  const params = new URLSearchParams({ address });
  return apiClient.get(`/auto-invest/rule?${params.toString()}`, { token: token, signal });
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
  return apiClient.put(`/auto-invest/rule`, { address, ...rule }, { token: token });
}

export async function disableAutoInvest(
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/auto-invest/disable`, { address }, { token: token });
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
  signal?: AbortSignal,): Promise<AutoInvestExecutedEvent[]> {
  const params = new URLSearchParams({ address, limit: String(limit) });
  return apiClient.get(`/auto-invest/events?${params.toString()}`, { token: token, signal });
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
  signal?: AbortSignal,): Promise<SavedAutoInvestRule[]> {
  const params = new URLSearchParams({ address: wallet });
  const json = await apiClient.get<any>(`/auto-invest/rules?${params.toString()}`, { token: token, signal });
  return Array.isArray(json) ? json : (json.rules ?? []);
}

export async function createAutoInvestRule(
  wallet: string,
  rule: SavedAutoInvestRuleInput,
  token?: string,
): Promise<SavedAutoInvestRule> {
  return apiClient.post(`/auto-invest/rules`, { address: wallet, ...rule }, { token: token });
}

export async function updateAutoInvestRule(
  wallet: string,
  id: string,
  rule: SavedAutoInvestRuleInput,
  token?: string,
): Promise<SavedAutoInvestRule> {
  return apiClient.put(`/auto-invest/rules/${encodeURIComponent(id)}`, { address: wallet, ...rule }, { token: token });
}

export async function setAutoInvestRuleEnabled(
  wallet: string,
  id: string,
  isEnabled: boolean,
  token?: string,
): Promise<SavedAutoInvestRule> {
  return apiClient.post(`/auto-invest/rules/${encodeURIComponent(id)}/enabled`, { address: wallet, is_enabled: isEnabled }, { token: token });
}

export async function deleteAutoInvestRule(
  wallet: string,
  id: string,
  token?: string,
): Promise<void> {
  const params = new URLSearchParams({ address: wallet });
  await apiClient.delete<void>(
    `/auto-invest/rules/${encodeURIComponent(id)}?${params.toString()}`,
    { token, parseAs: "void" },
  );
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
  signal?: AbortSignal,): Promise<RolloverConfigResponse> {
  const params = new URLSearchParams({ address });
  return apiClient.get(`/rollover/config?${params.toString()}`, { token: token, signal });
}

export async function setRolloverConfig(
  address: string,
  config: RolloverConfigPayload,
  token?: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  return apiClient.put(`/rollover/config`, { address, method: "set_rollover_config", ...config }, { token: token });
}

export async function disableRollover(
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/rollover/disable`, { address, method: "disable_rollover" }, { token: token });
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
  signal?: AbortSignal,): Promise<RolloverExecutedEvent[]> {
  const params = new URLSearchParams({ address, limit: String(limit) });
  return apiClient.get(`/rollover/events?${params.toString()}`, { token: token, signal });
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
  signal?: AbortSignal,): Promise<InvestorLoyalty> {
  return apiClient.get(`/investors/${encodeURIComponent(wallet)}/loyalty`, { signal });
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
  signal?: AbortSignal,): Promise<LoyaltyLedgerResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  const json = await apiClient.get<any>(`/investors/${encodeURIComponent(wallet)}/loyalty/ledger?${params.toString()}`, { signal });
  return {
    entries: Array.isArray(json) ? json : (json.entries ?? []),
    has_more: Boolean(json?.has_more ?? false),
    next_cursor: json?.next_cursor ?? null,
  };
}

export async function claimAllYieldTranches(
  walletAddress: string,
): Promise<ClaimTrancheResult> {
  return apiClient.post(`/investor/yield-vesting/claim-all`, { wallet_address: walletAddress });
}

export async function claimYieldTranche(
  trancheId: string,
): Promise<ClaimTrancheResult> {
  return apiClient.post<ClaimTrancheResult>(
    `/investor/yield-vesting/${encodeURIComponent(trancheId)}/claim`,
  );
}

export async function fetchInvestorReputation(
  wallet: string,
  signal?: AbortSignal,
): Promise<InvestorReputation> {
  const payload = await apiClient.get<any>(
    `/investors/${encodeURIComponent(wallet)}/reputation`,
    { signal },
  );
  return normalizeInvestorReputation(payload, wallet);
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

export interface ClaimTrancheResult {
  success: boolean;
  transaction_hash?: string;
  claimed_amount: number;
}

export type ReputationTier = "Verified" | "Trusted" | "New";

export interface ReputationScoreHistoryPoint {
  date: string;
  score: number;
}

function normalizeInvestorReputation(
  raw: any,
  wallet: string,
): InvestorReputation {
  const score = Number(
    raw.score ?? raw.reputation_score ?? raw.reputationScore ?? 0,
  );
  const breakdown = raw.breakdown ?? raw;
  return {
    wallet: raw.wallet ?? raw.address ?? wallet,
    score,
    tier: (raw.tier as ReputationTier) ?? getReputationTier(score),
    investments_completed: Number(
      raw.investments_completed ??
        breakdown.investments_completed ??
        breakdown.investmentsCompleted ??
        raw.investmentsCompleted ??
        0,
    ),
    governance_votes: Number(
      raw.governance_votes ??
        breakdown.governance_votes ??
        breakdown.governanceVotes ??
        raw.governanceVotes ??
        0,
    ),
    platform_tenure_days: Number(
      raw.platform_tenure_days ??
        breakdown.platform_tenure_days ??
        breakdown.platformTenureDays ??
        raw.platformTenureDays ??
        raw.tenure_days ??
        0,
    ),
    history: normalizeReputationHistory(
      raw.history ?? raw.score_history ?? raw,
    ),
  };
}

function normalizeReputationHistory(raw: any): ReputationScoreHistoryPoint[] {
  const list = Array.isArray(raw) ? raw : (raw?.history ?? raw?.points ?? []);
  return (Array.isArray(list) ? list : []).map((p: any) => ({
    date: String(p.date ?? p.timestamp ?? p.created_at ?? ""),
    score: Number(p.score ?? p.value ?? 0),
  }));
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
  signal?: AbortSignal,): Promise<OnboardingBonus | null> {
  try {
    return await apiClient.get(`/investors/${encodeURIComponent(wallet)}/onboarding-bonus`, { signal });
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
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

export async function fetchEscapeStatus(signal?: AbortSignal): Promise<EscapeStatus> {
  const raw = await apiClient.get<any>(`/protocol/escape`, { signal });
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

export async function fetchEscapePositions(wallet: string, signal?: AbortSignal): Promise<EscapePosition[]> {
  const raw = await apiClient.get<any>(`/protocol/escape/positions?wallet=${encodeURIComponent(wallet)}`, { signal });
  const rows: any[] = Array.isArray(raw) ? raw : (raw?.positions ?? []);
  return rows.map((row) => ({
    invoice_id: String(row.invoice_id),
    invoice_title: row.invoice_title ?? String(row.invoice_id),
    committed: finiteOr(row.committed),
    recoverable: finiteOr(row.recoverable ?? row.preview_amount),
    withdrawn: Boolean(row.withdrawn),
    withdrawn_at: row.withdrawn_at ?? null,
    tx_hash: row.tx_hash ?? null,
  }));
}

export async function submitEscapeWithdraw(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string; amount?: number }> {
  return apiClient.post<{ tx_hash?: string; amount?: number }>(
    "/protocol/escape/withdraw",
    { invoice_id: invoiceId, wallet },
    { token },
  );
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
export function normalizeExitPreview(raw: any, invoiceId: string): ExitPreview {
  const commitment = Math.max(0, finiteOr(raw?.commitment));
  const waived = Boolean(raw?.fee_waived);
  const feePercent = waived
    ? 0
    : raw?.fee_bps != null
      ? finiteOr(raw.fee_bps) / 100
      : Math.max(0, finiteOr(raw?.fee_percent));
  const feeAmount = waived
    ? 0
    : roundStroops(
        Math.min(
          commitment,
          Math.max(
            0,
            raw?.fee_amount != null ? finiteOr(raw.fee_amount) : (commitment * feePercent) / 100,
          ),
        ),
      );
  const nextPercent =
    raw?.next_fee_bps != null
      ? finiteOr(raw.next_fee_bps) / 100
      : raw?.next_fee_percent != null
        ? finiteOr(raw.next_fee_percent)
        : null;
  let trend: ExitFeeTrend = "flat";
  if (nextPercent != null && !waived) {
    if (nextPercent > feePercent) trend = "rising";
    else if (nextPercent < feePercent) trend = "falling";
  }
  return {
    invoice_id: raw?.invoice_id ?? invoiceId,
    commitment,
    fee_percent: feePercent,
    fee_amount: feeAmount,
    net_refund: roundStroops(commitment - feeAmount),
    fee_waived: waived,
    trend,
    next_fee_percent: waived ? null : nextPercent,
    next_change_at: waived ? null : (raw?.next_change_at ?? null),
  };
}

export async function fetchExitPreview(
  invoiceId: string,
  wallet: string,
  signal?: AbortSignal,
): Promise<ExitPreview> {
  const payload = await apiClient.get<any>(
    `/invoices/${encodeURIComponent(invoiceId)}/exit-preview?wallet=${encodeURIComponent(wallet)}`,
    { signal },
  );
  return normalizeExitPreview(payload, invoiceId);
}

export async function withdrawCommitment(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string; refund?: number }> {
  return apiClient.post<{ tx_hash?: string; refund?: number }>(
    `/invoices/${encodeURIComponent(invoiceId)}/withdraw-commitment`,
    { wallet },
    { token },
  );
}
