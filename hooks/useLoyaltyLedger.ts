"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchLoyaltyLedger } from "@/lib/api/dividends";
import { queryKeys } from "@/lib/queryKeys";

export function loyaltyLedgerQueryKey(wallet: string | null) {
  return queryKeys.investor.loyaltyLedger(wallet);
}

export function useLoyaltyLedger(wallet: string | null | undefined) {
  return useInfiniteQuery({
    queryKey: loyaltyLedgerQueryKey(wallet ?? null),
    queryFn: ({ pageParam }) =>
      fetchLoyaltyLedger(wallet as string, pageParam as string | undefined),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.has_more ? (last.next_cursor ?? undefined) : undefined,
    enabled: Boolean(wallet),
    staleTime: 30 * 1000,
  });
}
