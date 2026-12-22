"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchTransferRestriction } from "@/lib/api/protocol";
import { queryKeys } from "@/lib/queryKeys";

export function useTransferRestriction(listingId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.secondaryMarket.transferCheck(listingId),
    queryFn: () => fetchTransferRestriction(listingId as string),
    enabled: enabled && Boolean(listingId),
    staleTime: 0,
    retry: false,
  });
}
