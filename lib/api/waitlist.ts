/**
 * Server-backed waitlist status (#818). Every displayed value — queue
 * position, totals, access estimate, referral count/code — comes from the
 * API; nothing is derived from the wallet address.
 */

import { API_BASE, ApiError, asRecord, authHeaders, numberFrom, readApiJson, stringFrom } from "./shared";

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
): Promise<WaitlistStatus | null> {
  const res = await fetch(
    `${API_BASE}/waitlist/${encodeURIComponent(address)}/status`,
    { headers: authHeaders(token), cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, "Failed to load waitlist status");
  const status = normalizeWaitlistStatus(await readApiJson<unknown>(res));
  if (!status) throw new Error("Server returned an incomplete waitlist status");
  return status;
}

export async function joinWaitlist(
  address: string,
  referralCode?: string,
  token?: string,
): Promise<WaitlistStatus> {
  const res = await fetch(`${API_BASE}/waitlist/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({
      wallet_address: address,
      ...(referralCode ? { referral_code: referralCode } : {}),
    }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to join the waitlist");
  const status = normalizeWaitlistStatus(await readApiJson<unknown>(res));
  if (!status) throw new Error("Server returned an incomplete waitlist status");
  return status;
}

/** Referral link is built from the server-issued code, never the address. */
export function buildReferralLink(referralCode: string, origin?: string): string {
  const base =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "https://stellarsettle.app");
  return `${base}/waitlist?ref=${encodeURIComponent(referralCode)}`;
}
