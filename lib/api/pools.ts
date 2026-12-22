import { API_BASE } from "./shared";
import { ApiNotFoundError } from "./errors";
export type { PoolRateModel, PoolRateModelParams } from "@/lib/pools";

export interface PoolInvoice {
  invoice_id: string;
  name: string;
  sector: string;
  /** Share of the pool, in percent. Weights across a pool sum to 100. */
  weight: number;
  /** Current yield of the underlying invoice, in percent. */
  yield_percentage: number;
}

export interface InvoicePool {
  id: string;
  name: string;
  description?: string;
  tvl: number;
  invoices: PoolInvoice[];
}

export interface InvoicePoolsResponse {
  pools: InvoicePool[];
}

export async function fetchInvoicePools(): Promise<InvoicePoolsResponse> {
  const res = await fetch(`${API_BASE}/pools`);
  if (!res.ok) throw new Error("Failed to fetch pools");
  return res.json();
}

export async function fetchInvoicePool(id: string): Promise<InvoicePool> {
  const res = await fetch(`${API_BASE}/pools/${encodeURIComponent(id)}`);
  if (res.status === 404) throw new ApiNotFoundError("Pool not found");
  if (!res.ok) throw new Error("Failed to fetch pool");
  return res.json();
}

export interface InvestPoolResult {
  success: boolean;
  invested_amount: number;
  tx_hash?: string;
}

/** Submits the `invest_pool` contract call: one transaction, all invoices. */
export async function investInPool(
  poolId: string,
  amount: number,
  wallet: string,
): Promise<InvestPoolResult> {
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/invest`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "invest_pool", amount, wallet }),
    },
  );
  if (!res.ok) throw new Error("Pool investment failed");
  return res.json();
}

export type { PoolRateModel, PoolRateModelParams } from "@/lib/pools";

/** Fetches the dynamic utilization rate model parameters and current point for a pool (#598). */
export async function fetchPoolRateModel(poolId: string): Promise<import("@/lib/pools").PoolRateModel> {
  const res = await fetch(`${API_BASE}/pools/${encodeURIComponent(poolId)}/rate-model`);
  if (res.status === 404) throw new ApiNotFoundError("Pool rate model not found");
  if (!res.ok) throw new Error("Failed to fetch pool rate model");
  const raw = await res.json();
  const base_rate = Number(raw.base_rate ?? raw.baseRate ?? 0);
  const kink_utilization = Number(raw.kink_utilization ?? raw.kinkUtilization ?? raw.kink ?? 80);
  const slope_1 = Number(raw.slope_1 ?? raw.slope1 ?? 0);
  const slope_2 = Number(raw.slope_2 ?? raw.slope2 ?? 0);
  const current_utilization = Number(
    raw.current_utilization ?? raw.currentUtilization ?? raw.utilization ?? 0,
  );
  const { calculatePoolYieldAtUtilization } = await import("@/lib/pools");
  const current_rate =
    raw.current_rate !== undefined || raw.currentRate !== undefined
      ? Number(raw.current_rate ?? raw.currentRate)
      : calculatePoolYieldAtUtilization(current_utilization, {
          base_rate,
          kink_utilization,
          slope_1,
          slope_2,
        });

  return {
    pool_id: String(raw.pool_id ?? raw.poolId ?? poolId),
    base_rate,
    kink_utilization,
    slope_1,
    slope_2,
    current_utilization,
    current_rate,
  };
}

/* ─── Pool subscriptions (#544) ────────────────────────────────────────────
 * A subscription invests a fixed amount into a pool on a schedule. Creating
 * one submits `create_subscription`; cancelling submits `cancel_subscription`.
 */

export type PoolSubscriptionInterval = "daily" | "weekly" | "monthly";

export interface PoolSubscription {
  id: string;
  pool_id: string;
  /** Amount invested on each execution, in XLM. */
  amount: number;
  interval: PoolSubscriptionInterval;
  next_execution_at: string;
  /** Sum of every execution so far, in XLM. */
  total_invested: number;
  is_active: boolean;
}

/** Resolves `null` when the wallet has no subscription to this pool (404). */
export async function fetchPoolSubscription(
  poolId: string,
  wallet: string,
): Promise<PoolSubscription | null> {
  const params = new URLSearchParams({ wallet });
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/subscription?${params.toString()}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch pool subscription");
  return res.json();
}

export interface CreatePoolSubscriptionInput {
  amount: number;
  interval: PoolSubscriptionInterval;
}

export async function createPoolSubscription(
  poolId: string,
  input: CreatePoolSubscriptionInput,
  wallet: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/subscription`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "create_subscription", wallet, ...input }),
    },
  );
  if (!res.ok) throw new Error("Failed to start pool subscription");
  return res.json();
}

export async function cancelPoolSubscription(
  poolId: string,
  wallet: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/pools/${encodeURIComponent(poolId)}/subscription`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method: "cancel_subscription", wallet }),
    },
  );
  if (!res.ok) throw new Error("Failed to cancel pool subscription");
  return res.json();
}

// ---------------------------------------------------------------------------
// Investor loyalty (#509)
