"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { fetchInvoices } from "@/lib/api/invoices";
import type { InvoicesResponse } from "@/lib/api/types";
import { queryKeys } from "@/lib/queryKeys";

export const INVOICES_QUERY_KEY = queryKeys.invoices.all;
export const STALE_TIME = 60 * 1000;

export function useInvoices() {
  return useInfiniteQuery<InvoicesResponse>({
    queryKey: INVOICES_QUERY_KEY,
    queryFn: ({ pageParam, signal }) => fetchInvoices(pageParam as string | undefined, undefined, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    staleTime: STALE_TIME,
  });
}
