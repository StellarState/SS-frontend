"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchWalletTransactions, type PlatformTransactionType } from "@/lib/api/wallet";
import { queryKeys } from "@/lib/queryKeys";

export const walletTransactionsQueryKey = (
  address: string,
  type: PlatformTransactionType | null
) => queryKeys.wallet.transactions(address, type);

/** Cursor-paginated platform transactions for a wallet (#294). */
export function useWalletTransactions(
  address: string | null | undefined,
  type: PlatformTransactionType | null,
  token?: string | null
) {
  return useInfiniteQuery({
    queryKey: walletTransactionsQueryKey(address ?? "", type),
    queryFn: ({ pageParam }) =>
      fetchWalletTransactions(
        address ?? "",
        { cursor: pageParam as string | undefined, type: type ?? undefined },
        token ?? undefined
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(address),
  });
}
