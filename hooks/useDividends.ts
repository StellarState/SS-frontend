"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { claimAllDividends, claimDividendCycle, fetchInvestorDividends } from "@/lib/api/dividends";
import { queryKeys } from "@/lib/queryKeys";
import { useSessionAccount } from "@/hooks/useSessionAccount";

export const DIVIDENDS_QUERY_KEY = queryKeys.investor.dividendsAll;

export function useInvestorDividends() {
  const account = useSessionAccount();
  return useQuery({
    queryKey: queryKeys.investor.dividends(account),
    queryFn: fetchInvestorDividends,
  });
}

export function useClaimDividendCycleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cycleId: string) => claimDividendCycle(cycleId),
    onSuccess: () => {
      toast.success("Dividend claimed successfully");
      queryClient.invalidateQueries({ queryKey: DIVIDENDS_QUERY_KEY });
    },
    onError: () => {
      toast.error("Dividend claim failed");
    },
  });
}

export function useClaimAllDividendsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => claimAllDividends(),
    onSuccess: () => {
      toast.success("All dividends claimed successfully");
      queryClient.invalidateQueries({ queryKey: DIVIDENDS_QUERY_KEY });
    },
    onError: () => {
      toast.error("Batch claim failed");
    },
  });
}
