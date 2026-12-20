/** Investor withholding configuration (#601). */

import { apiClient, asRecord, isCancelledError, numberFrom, stringFrom } from "./shared";

export interface WithholdingSettings {
  ratePercentage: number;
  recipientLabel: string;
}

/** Returns null when the contract service has no data or is unavailable. */
export async function fetchWithholding(
  signal?: AbortSignal,
): Promise<WithholdingSettings | null> {
  try {
    const payload = await apiClient.get<unknown>("/investor/withholding", { signal });
    const root = asRecord(payload);
    const rate = numberFrom(root.rate_percentage ?? root.ratePercentage, Number.NaN);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return null;
    return {
      ratePercentage: rate,
      recipientLabel: stringFrom(
        root.recipient_label ?? root.recipientLabel,
        "Withholding recipient"
      ),
    };
  } catch (error) {
    if (isCancelledError(error)) throw error;
    return null;
  }
}
