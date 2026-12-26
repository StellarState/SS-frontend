"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchPlatformActivity, type PlatformActivityEvent } from "@/lib/api/wallet";
import { queryKeys } from "@/lib/queryKeys";

export const PLATFORM_ACTIVITY_QUERY_KEY = queryKeys.platform.activityAll;
export const PLATFORM_ACTIVITY_REFETCH_INTERVAL = 30_000;

/** Issue #341: live platform activity feed, polled every 30s. */
export function usePlatformActivity(limit = 20) {
  return useQuery<PlatformActivityEvent[]>({
    queryKey: queryKeys.platform.activity(limit),
    queryFn: () => fetchPlatformActivity(limit),
    refetchInterval: PLATFORM_ACTIVITY_REFETCH_INTERVAL,
    staleTime: 15 * 1000,
  });
}
