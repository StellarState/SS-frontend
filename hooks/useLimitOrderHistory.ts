"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchLimitOrderHistory } from "@/lib/api/marketplace";
import { queryKeys } from "@/lib/queryKeys";

export function limitOrderHistoryQueryKey(walletAddress: string | null) {
  return queryKeys.limitOrders.history(walletAddress);
}

export function useLimitOrderHistory(
  walletAddress: string | null | undefined,
) {
  return useInfiniteQuery({
    queryKey: limitOrderHistoryQueryKey(walletAddress ?? null),
    queryFn: ({ pageParam }) =>
      fetchLimitOrderHistory(
        walletAddress as string,
        pageParam as string | undefined,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.has_more ? (last.next_cursor ?? undefined) : undefined,
    enabled: Boolean(walletAddress),
    staleTime: 30 * 1000,
  });
}
