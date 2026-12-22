"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvoiceRiskStatus } from "@/lib/api/invoiceMetrics";
import { queryKeys } from "@/lib/queryKeys";

export const invoiceRiskStatusQueryKey = (invoiceId: string) =>
  queryKeys.invoice.riskStatus(invoiceId);

export function useInvoiceRiskStatus(invoiceId: string, enabled = true) {
  return useQuery({
    queryKey: invoiceRiskStatusQueryKey(invoiceId),
    queryFn: () => fetchInvoiceRiskStatus(invoiceId),
    enabled: enabled && Boolean(invoiceId),
    refetchInterval: 60_000,
  });
}
