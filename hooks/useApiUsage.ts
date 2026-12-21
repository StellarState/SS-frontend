"use client";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

export interface ApiUsageDay {
  date: string;
  requests: number;
  errors: number;
  rateLimitHits: number;
}

export interface ApiUsageTopEndpoint {
  endpoint: string;
  count: number;
}

export interface ApiUsageResponse {
  days: ApiUsageDay[];
  quotaUsed: number;
  quotaLimit: number;
  /** Busiest endpoints in the window; absent on older responses. */
  topEndpoints?: ApiUsageTopEndpoint[];
}

export const apiUsageQueryKey = (keyId: string, from: string, to: string) =>
  queryKeys.creatorKeys.apiUsage(keyId, from, to);

async function fetchApiUsage(
  keyId: string,
  from: string,
  to: string
): Promise<ApiUsageResponse> {
  const params = new URLSearchParams({ from, to });
  const res = await fetch(`/api/keys/${keyId}/usage?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch API usage");
  return res.json();
}

export function useApiUsage(keyId: string, from: string, to: string) {
  return useQuery({
    queryKey: apiUsageQueryKey(keyId, from, to),
    queryFn: () => fetchApiUsage(keyId, from, to),
    enabled: Boolean(keyId),
    staleTime: 60 * 1000,
  });
}
