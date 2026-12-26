"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchCreatorRevenue } from "@/lib/api/creatorKeysGovernance";
import { queryKeys } from "@/lib/queryKeys";

export const creatorRevenueQueryKey = (keyId: string) =>
  queryKeys.creatorKeys.revenue(keyId);

export function useCreatorRevenue(keyId: string, token?: string | null) {
  return useQuery({
    queryKey: creatorRevenueQueryKey(keyId),
    queryFn: () => fetchCreatorRevenue(keyId, token ?? undefined),
  });
}
