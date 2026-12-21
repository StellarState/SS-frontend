"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchInvestorPayouts } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useSessionAccount } from "@/hooks/useSessionAccount";
import { userScopedKey } from "@/lib/sessionScope";

/** Shared payout query used by the dashboard card and portfolio tab. */
export function useInvestorPayouts() {
  const account = useSessionAccount();
  return useInfiniteQuery({
    queryKey: queryKeys.investor.payouts(account),
    queryFn: ({ pageParam, signal }) =>
      fetchInvestorPayouts(pageParam as string | undefined, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.has_more ? (last.next_cursor ?? undefined) : undefined,
  });
}
