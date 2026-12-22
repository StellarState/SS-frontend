"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvestorReputation, type InvestorReputation } from "@/lib/api/exit";
import { queryKeys } from "@/lib/queryKeys";

export const INVESTOR_REPUTATION_QUERY_KEY = queryKeys.investor.reputationAll;

/** Issue #342: investor reputation score + breakdown + history. */
export function useInvestorReputation(wallet: string | null | undefined) {
  return useQuery<InvestorReputation>({
    queryKey: queryKeys.investor.reputation(wallet),
    queryFn: () => fetchInvestorReputation(wallet as string),
    enabled: Boolean(wallet),
    staleTime: 60 * 1000,
  });
}
