"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvoiceOrderBook } from "@/lib/api/marketplace";
import { queryKeys } from "@/lib/queryKeys";

export const ORDER_BOOK_POLL_INTERVAL_MS = 30 * 1000;

export const INVOICE_ORDER_BOOK_QUERY_KEY = queryKeys.invoice.orderBookAll;

export function useInvoiceOrderBook(invoiceId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.invoice.orderBook(invoiceId),
    queryFn: ({ signal }) => fetchInvoiceOrderBook(invoiceId as string, signal),
    enabled: Boolean(invoiceId),
    refetchInterval: ORDER_BOOK_POLL_INTERVAL_MS,
    refetchIntervalInBackground: true,
  });
}
