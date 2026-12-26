"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchInvestorLoyalty } from "@/lib/api/dividends";
import { queryKeys } from "@/lib/queryKeys";

export function useInvestorLoyalty(wallet: string | null) {
  return useQuery({
    queryKey: queryKeys.investor.loyalty(wallet),
    queryFn: () => fetchInvestorLoyalty(wallet as string),
    enabled: Boolean(wallet),
  });
}
