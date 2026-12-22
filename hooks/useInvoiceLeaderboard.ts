"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvoiceLeaderboard, type InvoiceLeaderboardMetric } from "@/lib/api/invoiceMetrics";
import { queryKeys } from "@/lib/queryKeys";

export function useInvoiceLeaderboard(metric: InvoiceLeaderboardMetric) {
  return useQuery({
    queryKey: queryKeys.invoices.leaderboard(metric),
    queryFn: () => fetchInvoiceLeaderboard(metric),
    staleTime: 60 * 1000,
  });
}
