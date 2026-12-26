import { API_BASE, authHeaders } from "./shared";
import { arrayField, arrayFrom, asRecord, nullableStringField, stringField } from "@/lib/unknown";
import { readErrorMessage } from "./errors";
import type { ProtocolStatus } from "./types";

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
