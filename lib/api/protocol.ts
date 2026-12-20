/** Domain API client: protocol (#864). */

import { parseInvestError } from "@/lib/investCurrency";
import { ApiError, apiClient, isNotFound } from "./shared";
import type { NettingAgreement, NettingDirection, NettingParty } from "@/lib/analytics/netting";
import type { RateAuctionData } from "@/lib/analytics/rateAuction";

export interface FeatureComponent142Input {
  label?: string;
  metadata?: Record<string, unknown>;
}

export interface FeatureComponent142State {
  label: string;
  metadata: Record<string, unknown>;
  ready: boolean;
}

/* Placeholder helper for the generated FeatureComponent142 stub. */
function helperFunction142(label: string): string {
  return label.trim();
}

export function FeatureComponent142(
  input: FeatureComponent142Input = {},
): FeatureComponent142State {
  const label = helperFunction142(input.label ?? "New Feature 142");

  return {
    label,
    metadata: input.metadata ?? {},
    ready: label.length > 0,
  };
}

/** Protocol-wide status, including the minimum investment floor the contract
 * enforces (issue #116) ? must be read from here rather than hardcoded, since
 * it can change independently of any one invoice. */
export async function fetchProtocolStatus(
  signal?: AbortSignal,
): Promise<ProtocolStatus> {
  return apiClient.get(`/protocol/status`, { signal });
}

export interface XlmUsdRate {
  rate: number;
}

/** Live XLM/USD exchange rate for the currency toggle. */
export async function fetchXlmUsdRate(
  signal?: AbortSignal,
): Promise<XlmUsdRate> {
  return apiClient.get(`/rates/xlm-usd`, { signal });
}

/**
 * FX oracle rates for the display-currency toggle (#504): the value of 1 XLM
 * in USDC, EURC and NGNC, plus when the oracle last updated.
 */
export interface FxRatesResponse {
  rates: { USD?: number; EUR?: number; NGN?: number };
  updated_at: string;
}

export async function fetchFxRates(
  signal?: AbortSignal,
): Promise<FxRatesResponse> {
  return apiClient.get<FxRatesResponse>("/rates/fx", {
    cache: "no-store",
    signal,
  });
}

export type { PoolRateModel, PoolRateModelParams } from "@/lib/pools";

// ---------------------------------------------------------------------------
// Referral tier (#513)
// ---------------------------------------------------------------------------

export const REFERRAL_TIERS = ["standard", "plus", "elite"] as const;

export type ReferralTierName = (typeof REFERRAL_TIERS)[number];

export interface ReferralTierDefinition {
  tier: ReferralTierName;
  /** Cumulative referred volume needed to reach this tier. */
  threshold: number;
  /** Commission earned on referred volume, in percent. */
  commission_rate: number;
}

export interface ReferralTierStatus {
  tier: ReferralTierName;
  /** Cumulative volume invested by the investors this wallet referred. */
  cumulative_referred_volume: number;
  tiers: ReferralTierDefinition[];
}

export async function fetchReferralTier(
  wallet: string,
  signal?: AbortSignal,
): Promise<ReferralTierStatus> {
  return apiClient.get<ReferralTierStatus>(
    `/referrals/${encodeURIComponent(wallet)}/tier`,
    { signal },
  );
}

export interface ProtocolStatus {
  min_investment: number;
  [key: string]: unknown;
}

export interface IpfsUploadResult {
  cid: string;
  url: string;
}

export async function fetchNettingAgreements(
  jwt?: string,
  signal?: AbortSignal,
): Promise<NettingAgreement[]> {
  return apiClient.get<NettingAgreement[]>("/issuer/netting/agreements", {
    token: jwt,
    signal,
  });
}

export interface ProposeNettingInput {
  debtor: string;
  creditor: string;
  invoices: Array<{
    id: string;
    direction: NettingDirection;
    amount: number;
  }>;
}

async function postWithInvestError<T>(
  path: string,
  body?: unknown,
  jwt?: string,
): Promise<T> {
  try {
    return await apiClient.post<T>(path, body, { token: jwt });
  } catch (error) {
    if (error instanceof ApiError && error.status > 0) {
      throw parseInvestError(error.details ?? null);
    }
    throw error;
  }
}

export async function proposeNettingAgreement(
  input: ProposeNettingInput,
  jwt?: string,
): Promise<NettingAgreement> {
  return postWithInvestError<NettingAgreement>(
    "/issuer/netting/agreements",
    input,
    jwt,
  );
}

export async function respondNettingConsent(
  agreementId: string,
  party: NettingParty,
  consent: boolean,
  jwt?: string,
): Promise<NettingAgreement> {
  return postWithInvestError<NettingAgreement>(
    `/issuer/netting/agreements/${encodeURIComponent(agreementId)}/consent`,
    { party, consent },
    jwt,
  );
}

export async function settleNettingAgreement(
  agreementId: string,
  jwt?: string,
): Promise<NettingAgreement> {
  return postWithInvestError<NettingAgreement>(
    `/issuer/netting/agreements/${encodeURIComponent(agreementId)}/settle`,
    undefined,
    jwt,
  );
}

export async function cancelNettingAgreement(
  agreementId: string,
  jwt?: string,
): Promise<NettingAgreement> {
  return postWithInvestError<NettingAgreement>(
    `/issuer/netting/agreements/${encodeURIComponent(agreementId)}/cancel`,
    undefined,
    jwt,
  );
}

export async function fetchRateAuction(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<RateAuctionData | null> {
  try {
    return await apiClient.get<RateAuctionData>(
      `/invoices/${encodeURIComponent(invoiceId)}/rate-auction`,
      { signal },
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export interface CommitRateAuctionInput {
  invoiceId: string;
  amount: number;
  /** Rate displayed and locked at the moment of commitment. */
  lockedRate: number;
}

export async function commitRateAuction(
  input: CommitRateAuctionInput,
  jwt?: string,
): Promise<{ commitment_id: string }> {
  return postWithInvestError<{ commitment_id: string }>(
    `/invoices/${encodeURIComponent(input.invoiceId)}/rate-auction/commit`,
    { amount: input.amount, locked_rate: input.lockedRate },
    jwt,
  );
}

/* ─── Issuer tier, limits & progress (#604) ────────────────────────────────── */

export type {
  IssuerTierConfig,
  IssuerTierDemotion,
  IssuerTierHistoryCounts,
  IssuerTierLimits,
  IssuerTierName,
  IssuerTierNextRequirements,
  IssuerTierStatus,
} from "@/lib/issuers";
