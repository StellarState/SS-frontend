"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  fetchInvoiceCover,
  fetchUnderwritingPositions,
  releaseInvoiceCover,
  stakeInvoiceCover,
} from "@/lib/api/invoices";
import { queryKeys } from "@/lib/queryKeys";

export const invoiceCoverQueryKey = (invoiceId: string, wallet?: string | null) =>
  queryKeys.invoice.cover(invoiceId, wallet);

export const underwritingPositionsQueryKey = (wallet: string | null | undefined) =>
  queryKeys.investor.underwriting(wallet);

/**
 * Staked cover and remaining capacity for an invoice, read from the contract
 * service (#587). Passing the connected wallet also returns its own stake so
 * the panel can offer Release.
 */
export function useInvoiceCover(invoiceId: string, wallet?: string | null) {
  return useQuery({
    queryKey: invoiceCoverQueryKey(invoiceId, wallet),
    queryFn: () => fetchInvoiceCover(invoiceId, wallet),
    enabled: Boolean(invoiceId),
    staleTime: 15_000,
  });
}

export function useUnderwritingPositions(wallet: string | null | undefined) {
  return useQuery({
    queryKey: underwritingPositionsQueryKey(wallet),
    queryFn: () => fetchUnderwritingPositions(wallet!),
    enabled: Boolean(wallet),
  });
}

function useInvalidateCover(invoiceId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.invoice.coverAll(invoiceId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.investor.underwritingAll });
  };
}

export function useStakeCoverMutation(invoiceId: string) {
  const invalidate = useInvalidateCover(invoiceId);
  return useMutation({
    mutationFn: ({ wallet, amount }: { wallet: string; amount: number }) =>
      stakeInvoiceCover(invoiceId, wallet, amount),
    onSuccess: () => {
      toast.success("Cover staked");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Could not stake cover"),
  });
}

export function useReleaseStakeMutation(invoiceId: string) {
  const invalidate = useInvalidateCover(invoiceId);
  return useMutation({
    mutationFn: ({ wallet }: { wallet: string }) => releaseInvoiceCover(invoiceId, wallet),
    onSuccess: () => {
      toast.success("Stake released");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message || "Could not release stake"),
  });
}
