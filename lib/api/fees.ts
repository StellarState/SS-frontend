import { API_BASE, authHeaders } from "./shared";
import { asRecord, numberField, stringField } from "@/lib/unknown";
import { ApiForbiddenError, readErrorMessage } from "./errors";
import type { Invoice } from "./types";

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

export interface FeeTierInfo {
  fee_percentage: number;
  tier_label: string;
  volume_24h: number;
  tiers: FeeTierEntry[];
  is_lowest_tier: boolean;
}

export async function fetchFeeTier(): Promise<FeeTierInfo> {
  const res = await fetch(`${API_BASE}/protocol/fee-tier`);
  if (!res.ok) throw new Error("Failed to fetch fee tier");
  return normalizeFeeTierInfo(await res.json());
}

export interface FeeTierEntry {
  tier: string;
  min_volume: number;
  fee_percentage: number;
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

export type ExitFeeTrend = "rising" | "falling" | "flat";
