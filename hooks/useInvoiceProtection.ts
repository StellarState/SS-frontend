"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvoiceProtection, type InvoiceProtectionInfo } from "@/lib/api/invoiceMetrics";
import { queryKeys } from "@/lib/queryKeys";

export const INVOICE_PROTECTION_QUERY_KEY = queryKeys.invoice.protectionAll;
export const INVOICE_PROTECTION_REFETCH_INTERVAL = 60_000;

/** Issue #343: sell tax % + buyback pool balance, refreshed every 60s. */
export function useInvoiceProtection(invoiceId: string | null | undefined) {
  return useQuery<InvoiceProtectionInfo>({
    queryKey: queryKeys.invoice.protection(invoiceId),
    queryFn: () => fetchInvoiceProtection(invoiceId as string),
    enabled: Boolean(invoiceId),
    refetchInterval: INVOICE_PROTECTION_REFETCH_INTERVAL,
    staleTime: 30 * 1000,
  });
}
