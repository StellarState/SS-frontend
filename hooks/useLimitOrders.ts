"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  cancelLimitOrder,
  fetchActiveLimitOrders,
  placeLimitOrder,
  type PlaceLimitOrderInput,
} from "@/lib/api/marketplace";
import { queryKeys } from "@/lib/queryKeys";

export const LIMIT_ORDERS_QUERY_KEY = queryKeys.limitOrders.all;

export function limitOrdersQueryKey(walletAddress: string) {
  return queryKeys.limitOrders.byAccount(walletAddress);
}

export function useLimitOrders(walletAddress: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.limitOrders.byAccount(walletAddress),
    queryFn: () => fetchActiveLimitOrders(walletAddress!),
    enabled: Boolean(walletAddress),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function usePlaceLimitOrderMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: PlaceLimitOrderInput) => placeLimitOrder(input),
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: LIMIT_ORDERS_QUERY_KEY });
      toast.success(
        `Limit order placed for ${input.fraction_amount} fractions at max ${input.max_price_per_fraction} XLM/fraction`
      );
    },
    onError: (err: Error) => {
      toast.error(err.message ?? "Failed to place limit order");
    },
  });
}

export function useCancelLimitOrderMutation(walletAddress: string | null | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: string) => cancelLimitOrder(orderId),
    onMutate: async (orderId) => {
      // Optimistic removal — remove from the cached list immediately.
      await queryClient.cancelQueries({
        queryKey: queryKeys.limitOrders.byAccount(walletAddress),
      });
      const previous = queryClient.getQueryData<Awaited<ReturnType<typeof fetchActiveLimitOrders>>>(
        queryKeys.limitOrders.byAccount(walletAddress)
      );
      queryClient.setQueryData(
        queryKeys.limitOrders.byAccount(walletAddress),
        (old: typeof previous) => (old ? old.filter((o) => o.id !== orderId) : old)
      );
      return { previous };
    },
    onError: (_err, _orderId, context) => {
      // Roll back on error.
      if (context?.previous !== undefined) {
        queryClient.setQueryData(
          queryKeys.limitOrders.byAccount(walletAddress),
          context.previous
        );
      }
      toast.error("Failed to cancel order");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: LIMIT_ORDERS_QUERY_KEY });
    },
    onSuccess: () => {
      toast.success("Order cancelled");
    },
  });
}
