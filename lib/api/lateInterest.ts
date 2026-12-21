/** Typed late-interest client with explicit degradation (#607). */

import { apiClient, isNotFound } from "./shared";

export interface LateInterest {
  invoiceId: string;
  accrued: number;
  lastAccrualDate: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeLateInterest(value: unknown, invoiceId: string): LateInterest | null {
  if (!isRecord(value)) return null;
  const accrued = value.accrued ?? value.accrued_interest ?? value.amount;
  if (typeof accrued !== "number" || !Number.isFinite(accrued)) return null;
  const lastAccrualDate = value.last_accrual_date ?? value.lastAccrualDate;
  return {
    invoiceId,
    accrued,
    lastAccrualDate: typeof lastAccrualDate === "string" ? lastAccrualDate : null,
  };
}

/** Returns null when the endpoint is missing or the payload is unusable. */
export async function fetchLateInterest(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<LateInterest | null> {
  if (!invoiceId) return null;
  try {
    const payload = await apiClient.get<unknown>(
      `/invoices/${encodeURIComponent(invoiceId)}/late-interest`,
      { signal },
    );
    return normalizeLateInterest(payload, invoiceId);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}
