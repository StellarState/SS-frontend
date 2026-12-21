/** Domain API client: pools (#864). */

import { ApiNotFoundError, apiClient, isNotFound } from "./shared";

// ---------------------------------------------------------------------------
// Syndicate co-investment (#507)
// ---------------------------------------------------------------------------

export interface SyndicateMember {
  address: string;
  amount: number;
}

export interface Syndicate {
  id: string;
  invoice_id: string;
  lead: string;
  min_co_invest: number;
  target: number;
  committed: number;
  members: SyndicateMember[];
  status: "open" | "executed" | "cancelled";
}

export interface InvoiceSyndicateResponse {
  /** Whether the invoice is large enough to be funded by a syndicate. */
  eligible: boolean;
  syndicate: Syndicate | null;
}

export type SyndicateContractMethod =
  | "create_syndicate"
  | "join_syndicate"
  | "exit_syndicate"
  | "execute_syndicate";

export async function fetchInvoiceSyndicate(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceSyndicateResponse> {
  return apiClient.get<InvoiceSyndicateResponse>(
    `/invoices/${encodeURIComponent(invoiceId)}/syndicate`,
    { signal },
  );
}

export async function submitSyndicateCall(
  invoiceId: string,
  method: SyndicateContractMethod,
  wallet: string,
  args: { min_co_invest?: number; amount?: number } = {},
): Promise<{ success: boolean; tx_hash?: string }> {
  return apiClient.post<{ success: boolean; tx_hash?: string }>(
    `/invoices/${encodeURIComponent(invoiceId)}/syndicate`,
    { method, wallet, ...args },
  );
}

// ---------------------------------------------------------------------------
// Invoice pools (#508)
// ---------------------------------------------------------------------------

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

export async function fetchInvoicePools(
  signal?: AbortSignal,
): Promise<InvoicePoolsResponse> {
  return apiClient.get(`/pools`, { signal });
}

export async function fetchInvoicePool(
  id: string,
  signal?: AbortSignal,
): Promise<InvoicePool> {
  try {
    return await apiClient.get<InvoicePool>(
      `/pools/${encodeURIComponent(id)}`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) throw new ApiNotFoundError("Pool not found");
    throw error;
  }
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
  return apiClient.post<InvestPoolResult>(
    `/pools/${encodeURIComponent(poolId)}/invest`,
    { method: "invest_pool", amount, wallet },
  );
}

/** Fetches the dynamic utilization rate model parameters and current point for a pool (#598). */
export async function fetchPoolRateModel(
  poolId: string,
  signal?: AbortSignal,
): Promise<import("@/lib/pools").PoolRateModel> {
  let raw: Record<string, unknown>;
  try {
    raw = await apiClient.get<Record<string, unknown>>(
      `/pools/${encodeURIComponent(poolId)}/rate-model`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) throw new ApiNotFoundError("Pool rate model not found");
    throw error;
  }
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
  signal?: AbortSignal,
): Promise<PoolSubscription | null> {
  const params = new URLSearchParams({ wallet });
  try {
    return await apiClient.get<PoolSubscription>(
      `/pools/${encodeURIComponent(poolId)}/subscription?${params.toString()}`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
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
  return apiClient.post<{ success: boolean; tx_hash?: string }>(
    `/pools/${encodeURIComponent(poolId)}/subscription`,
    { method: "create_subscription", wallet, ...input },
  );
}

export async function cancelPoolSubscription(
  poolId: string,
  wallet: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  return apiClient.post<{ success: boolean; tx_hash?: string }>(
    `/pools/${encodeURIComponent(poolId)}/subscription`,
    { method: "cancel_subscription", wallet },
  );
}
