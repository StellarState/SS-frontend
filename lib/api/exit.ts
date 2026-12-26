import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, booleanField, enumField, firstDefined, nullableNumberField, nullableStringField, numberField, recordField, stringField } from "@/lib/unknown";
import { finiteOr, readErrorMessage, roundStroops } from "./errors";
import type { ExitFeeTrend } from "./fees";
import type { ReputationScoreHistoryPoint } from "./invoices";
import { REPUTATION_TIERS, getReputationTier } from "./types";
import type { ReputationTier } from "./types";

export async function fetchInvestorReputation(
  wallet: string,
): Promise<InvestorReputation> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/reputation`,
  );
  if (!res.ok) throw new Error("Failed to fetch investor reputation");
  return normalizeInvestorReputation(await res.json(), wallet);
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
