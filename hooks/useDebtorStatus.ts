"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchDebtorStatus } from "@/lib/api/debtorStatus";
import { queryKeys } from "@/lib/queryKeys";

export function useDebtorStatus(debtorHash?: string | null) {
  return useQuery({
    queryKey: queryKeys.debtorStatus(debtorHash ?? "unknown"),
    queryFn: () => fetchDebtorStatus(debtorHash as string),
    enabled: Boolean(debtorHash),
    staleTime: 30_000,
  });
}
