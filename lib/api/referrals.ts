/** Server-backed referral codes and attributed referrals (#821). */

import { API_BASE, authHeaders, readApiJson } from "./shared";
import type { AttributedReferral } from "@/lib/referralAttribution";

export interface ReferralCodeRecord {
  code: string;
  wallet: string;
  createdAt?: string;
}

function normalizeCode(raw: unknown, wallet: string): ReferralCodeRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code : "";
  if (!code) return null;
  return {
    code,
    wallet:
      typeof record.wallet === "string" ? record.wallet : wallet,
    createdAt:
      typeof record.createdAt === "string"
        ? record.createdAt
        : typeof record.created_at === "string"
          ? record.created_at
          : undefined,
  };
}

function normalizeReferral(raw: unknown): AttributedReferral | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id : "";
  if (!id) return null;

  const stage = typeof record.stage === "string" ? record.stage : "pending";
  const rewardState =
    typeof record.rewardState === "string"
      ? record.rewardState
      : typeof record.reward_state === "string"
        ? record.reward_state
        : "pending";

  return {
    id,
    referralCode:
      typeof record.referralCode === "string"
        ? record.referralCode
        : typeof record.referral_code === "string"
          ? record.referral_code
          : "",
    referrerWallet:
      typeof record.referrerWallet === "string"
        ? record.referrerWallet
        : typeof record.referrer_wallet === "string"
          ? record.referrer_wallet
          : "",
    refereeWallet:
      typeof record.refereeWallet === "string"
        ? record.refereeWallet
        : typeof record.referee_wallet === "string"
          ? record.referee_wallet
          : "",
    refereeName:
      typeof record.refereeName === "string"
        ? record.refereeName
        : typeof record.referee_name === "string"
          ? record.referee_name
          : "",
    stage: stage as AttributedReferral["stage"],
    rewardState: rewardState as AttributedReferral["rewardState"],
    investedAmount: Number(record.investedAmount ?? record.invested_amount ?? 0),
    reward: Number(record.reward ?? 0),
    attributedAt:
      typeof record.attributedAt === "string"
        ? record.attributedAt
        : typeof record.attributed_at === "string"
          ? record.attributed_at
          : new Date().toISOString(),
  } as AttributedReferral;
}

export async function fetchReferralCode(
  wallet: string,
  jwt?: string
): Promise<ReferralCodeRecord> {
  const res = await fetch(
    `${API_BASE}/referrals/${encodeURIComponent(wallet)}/code`,
    { headers: authHeaders(jwt) }
  );
  if (!res.ok) throw new Error("Failed to load referral code");
  const payload = await readApiJson<unknown>(res);
  const record = normalizeCode(payload, wallet);
  if (!record) throw new Error("Server did not return a referral code");
  return record;
}

export async function regenerateReferralCode(
  wallet: string,
  jwt?: string
): Promise<ReferralCodeRecord> {
  const res = await fetch(
    `${API_BASE}/referrals/${encodeURIComponent(wallet)}/code/regenerate`,
    {
      method: "POST",
      headers: authHeaders(jwt),
    }
  );
  if (!res.ok) throw new Error("Failed to regenerate referral code");
  const payload = await readApiJson<unknown>(res);
  const record = normalizeCode(payload, wallet);
  if (!record) throw new Error("Server did not return a referral code");
  return record;
}

export async function fetchAttributedReferrals(
  wallet: string,
  jwt?: string
): Promise<AttributedReferral[]> {
  const res = await fetch(
    `${API_BASE}/referrals/${encodeURIComponent(wallet)}/referrals`,
    { headers: authHeaders(jwt) }
  );
  if (!res.ok) throw new Error("Failed to load attributed referrals");
  const payload = await readApiJson<unknown>(res);
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { referrals?: unknown[] })?.referrals)
      ? (payload as { referrals: unknown[] }).referrals
      : [];
  return rows
    .map(normalizeReferral)
    .filter((row): row is AttributedReferral => row !== null);
}
