"use client";

import { API_BASE } from "@/lib/api/shared";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";


export interface VelocityLimitData {
  limit: number | null;
  committed: number;
  windowEndTimes: string[];
  overrideLimit?: number;
}

export const VELOCITY_LIMIT_QUERY_KEY = queryKeys.investor.velocity;

export function useVelocityLimit() {
  return useQuery<VelocityLimitData>({
    queryKey: VELOCITY_LIMIT_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/investor/velocity`);
      if (!res.ok) throw new Error("Failed to fetch velocity limit");
      return res.json();
    },
    staleTime: 60 * 1000,
  });
}
