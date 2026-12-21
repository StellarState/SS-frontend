"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchAttestations } from "@/lib/api/attestations";
import { queryKeys } from "@/lib/queryKeys";

export function useAttestations(invoiceId: string) {
  return useQuery({
    queryKey: queryKeys.attestations(invoiceId),
    queryFn: () => fetchAttestations(invoiceId),
    enabled: Boolean(invoiceId),
    staleTime: 30_000,
  });
}
