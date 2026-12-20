/**
 * Server-backed waitlist status (#818). Every displayed value — queue
 * position, totals, access estimate, referral count/code — comes from the
 * API; nothing is derived from the wallet address.
 */

import { apiClient, ApiError, asRecord, isNotFound, numberFrom, stringFrom } from "./shared";

export interface WaitlistStatus {
  queuePosition: number;
  totalQueue: number;
  estimatedAccessDate: string;
  referralCount: number;
  referralCode: string;
  /** Referrals still needed to move up one tier, as reported by the server. */
  referralsToNextTier: number;
}

export function normalizeWaitlistStatus(raw: unknown): WaitlistStatus | null {
  const record = asRecord(raw);
  const queuePosition = numberFrom(record.queuePosition ?? record.queue_position ?? record.position, NaN);
  const referralCode = stringFrom(record.referralCode) || stringFrom(record.referral_code);
  if (!Number.isFinite(queuePosition) || !referralCode) return null;
  return {
    queuePosition,
    totalQueue: numberFrom(record.totalQueue ?? record.total_queue ?? record.total),
    estimatedAccessDate:
      stringFrom(record.estimatedAccessDate) || stringFrom(record.estimated_access_date),
    referralCount: numberFrom(record.referralCount ?? record.referral_count),
    referralCode,
    referralsToNextTier: numberFrom(
      record.referralsToNextTier ?? record.referrals_to_next_tier ?? record.boostAmount,
    ),
  };
}

/** Returns null when the wallet is not registered (404). */
export async function fetchWaitlistStatus(
  address: string,
  token?: string,
  signal?: AbortSignal,
): Promise<WaitlistStatus | null> {
  try {
    const payload = await apiClient.get<unknown>(
      `/waitlist/${encodeURIComponent(address)}/status`,
      { token, cache: "no-store", signal },
    );
    const status = normalizeWaitlistStatus(payload);
    if (!status) throw new ApiError(502, "Server returned an incomplete waitlist status");
    return status;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function joinWaitlist(
  address: string,
  referralCode?: string,
  token?: string,
): Promise<WaitlistStatus> {
  const payload = await apiClient.post<unknown>(
    "/waitlist/join",
    {
      wallet_address: address,
      ...(referralCode ? { referral_code: referralCode } : {}),
    },
    { token },
  );
  const status = normalizeWaitlistStatus(payload);
  if (!status) throw new ApiError(502, "Server returned an incomplete waitlist status");
  return status;
}

/** Referral link is built from the server-issued code, never the address. */
export function buildReferralLink(referralCode: string, origin?: string): string {
  const base =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "https://stellarsettle.app");
  return `${base}/waitlist?ref=${encodeURIComponent(referralCode)}`;
}
