"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchReferralTier } from "@/lib/api/syndicate";
import { queryKeys } from "@/lib/queryKeys";

export const REFERRAL_TIER_QUERY_KEY = queryKeys.investor.referralTierAll;

export function useReferralTier(wallet: string | null) {
  return useQuery({
    queryKey: queryKeys.investor.referralTier(wallet),
    queryFn: () => fetchReferralTier(wallet as string),
    enabled: Boolean(wallet),
  });
}
