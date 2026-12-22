"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  fetchActivity,
  fetchPortfolioSummary,
  fetchRecentActivity,
  type ActivityEvent,
  type ActivityEventType,
  type PortfolioSummary,
  type UpcomingMaturity,
} from "@/lib/api/investments";
import { fetchUpcomingMaturities } from "@/lib/api/syndicate";
import { queryKeys } from "@/lib/queryKeys";
import { useSessionAccount } from "@/hooks/useSessionAccount";
import { useSessionAccount } from "@/hooks/useSessionAccount";
import { userScopedKey } from "@/lib/sessionScope";

export type { ActivityEvent, ActivityEventType, PortfolioSummary, UpcomingMaturity };

export function useActivity(
  type?: ActivityEventType,
  startDate?: string,
  endDate?: string
) {
  const account = useSessionAccount();
  return useInfiniteQuery({
    queryKey: queryKeys.investor.activity(type, startDate, endDate, account),
    queryKey: userScopedKey(["activity", type, startDate, endDate] as const, account),
    queryFn: ({ pageParam }) =>
      fetchActivity(pageParam as string | undefined, type, startDate, endDate),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
  });
}

export function usePortfolioSummary() {
  const account = useSessionAccount();
  return useQuery({
    queryKey: queryKeys.investor.portfolioSummary(account),
    queryKey: userScopedKey(["portfolio", "summary"] as const, account),
    queryFn: fetchPortfolioSummary,
  });
}

export function useRecentActivity(limit = 5) {
  const account = useSessionAccount();
  return useQuery({
    queryKey: queryKeys.investor.recentActivity(limit, account),
    queryKey: userScopedKey(["portfolio", "recent-activity", limit] as const, account),
    queryFn: () => fetchRecentActivity(limit),
  });
}

export function useUpcomingMaturities(limit = 3) {
  const account = useSessionAccount();
  return useQuery({
    queryKey: queryKeys.investor.upcomingMaturities(limit, account),
    queryKey: userScopedKey(["portfolio", "upcoming-maturities", limit] as const, account),
    queryFn: () => fetchUpcomingMaturities(limit),
  });
}

export function useActivityEvents(
  type?: ActivityEventType,
  startDate?: string,
  endDate?: string
): ActivityEvent[] {
  const { data } = useActivity(type, startDate, endDate);
  return data?.pages.flatMap((p) => p.events) ?? [];
}