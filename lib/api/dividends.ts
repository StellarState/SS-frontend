import { API_BASE } from "./shared";
import { arrayField, asRecord, booleanField, nullableStringField, numberField, stringField } from "@/lib/unknown";
import { readErrorMessage } from "./errors";
import { LOYALTY_TIERS } from "./investments";
import type { ClaimTrancheResult, InvoiceYieldVesting } from "./invoices";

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

export interface ScheduledContributionRecord {
  id: string;
  date: string;
  amount: number;
  sourceAccount: string;
  description?: string;
  recurring?: "none" | "weekly" | "monthly";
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

export async function fetchInvestorDividends(): Promise<InvestorDividendsResponse> {
  const res = await fetch(`${API_BASE}/investor/dividends`);
  if (!res.ok) throw new Error("Failed to fetch dividends");
  return normalizeInvestorDividends(await res.json());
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

export interface InvestorDividendsResponse {
  total_earned: number;
  total_pending: number;
  claimable: DividendCycle[];
  history: DividendClaimRecord[];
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
