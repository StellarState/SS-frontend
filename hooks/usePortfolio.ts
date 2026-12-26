"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchPortfolio } from "@/lib/api/investments";
import { useSandboxMode } from "@/hooks/useSandboxMode";
import { queryKeys } from "@/lib/queryKeys";
import { useSessionAccount } from "@/hooks/useSessionAccount";

export const PORTFOLIO_QUERY_KEY = queryKeys.portfolio.all;

export function usePortfolio() {
  const { isSandbox } = useSandboxMode();
  const account = useSessionAccount();
  // Prefix query key with "sandbox" in practice mode so caches stay separate.
  // #852: keys carry the account; prefix invalidation on PORTFOLIO_QUERY_KEY
  // still reaches them.
  const queryKey = isSandbox
    ? queryKeys.portfolio.sandbox(account)
    : queryKeys.portfolio.byAccount(account);
  return useQuery({
    queryKey,
    queryFn: fetchPortfolio,
    staleTime: 60 * 1000, // 60 seconds - serve cached data instantly
    gcTime: 5 * 60 * 1000, // 5 minutes - keep data in memory for garbage collection
  });
}
