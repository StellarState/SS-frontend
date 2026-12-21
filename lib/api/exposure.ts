/** Debtor exposure and platform cap data (#602). */

import { apiClient, asRecord, numberFrom } from "./shared";

export interface DebtorHeadroom {
  outstanding: number;
  cap: number;
  headroom: number;
}

/** Returns null when no cap is configured, so callers can hide the meter. */
export async function fetchDebtorHeadroom(
  debtorId: string,
  signal?: AbortSignal,
): Promise<DebtorHeadroom | null> {
  try {
    const payload = await apiClient.get<unknown>(
      `/debtors/${encodeURIComponent(debtorId)}/headroom`,
      { signal },
    );
    const root = asRecord(payload);
    const cap = numberFrom(root.cap ?? root.cap_amount, Number.NaN);
    if (!Number.isFinite(cap) || cap <= 0) return null;
    const outstanding = numberFrom(root.outstanding ?? root.outstanding_amount);
    return {
      outstanding,
      cap,
      headroom: Math.max(0, numberFrom(root.headroom, cap - outstanding)),
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    return null;
  }
}
