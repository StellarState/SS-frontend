"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvoiceBenchmark } from "@/lib/api/invoiceMetrics";
import { queryKeys } from "@/lib/queryKeys";

export function useInvoiceBenchmark(invoiceId: string) {
  return useQuery({
    queryKey: queryKeys.invoice.benchmark(invoiceId),
    queryFn: () => fetchInvoiceBenchmark(invoiceId),
    enabled: Boolean(invoiceId),
  });
}
