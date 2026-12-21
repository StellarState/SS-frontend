"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvoiceEvents } from "@/lib/maturity";
import { queryKeys } from "@/lib/queryKeys";

export function useInvoiceEvents(invoiceId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.invoice.events(invoiceId),
    queryFn: ({ signal }) => fetchInvoiceEvents(invoiceId, signal),
    enabled,
  });
}
