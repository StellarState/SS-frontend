"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  fetchDiscountRates,
  fetchPayoutAttempts,
  fetchRiskWeights,
  fetchSuspiciousInvoices,
  fetchUnmatchedPayments,
  matchUnmatchedPayment,
  previewDiscountQuote,
  previewPayoutRetry,
  previewRiskWeights,
  publishRiskWeights,
  restoreRiskWeightVersion,
  retryPayoutAttempt,
  reviewSuspiciousInvoice,
  updateDiscountRates,
  type DiscountRateValue,
  type RiskWeightValue,
  type SuspiciousReviewStatus,
  type SuspiciousSignalType,
} from "@/lib/api/adminTools";
import { queryKeys } from "@/lib/queryKeys";

export function useRiskWeights() {
  const { address, jwt } = useAuth();
  const token = jwt ?? "";
  const queryClient = useQueryClient();
  const queryKey = queryKeys.admin.riskWeights(address);

  const query = useQuery({
    queryKey,
    queryFn: () => fetchRiskWeights(token),
    enabled: Boolean(token),
    retry: false,
  });
  const preview = useMutation({
    mutationFn: (weights: RiskWeightValue[]) => previewRiskWeights(weights, token),
  });
  const publish = useMutation({
    mutationFn: (input: { weights: RiskWeightValue[]; note: string }) => publishRiskWeights(input, token),
    onSuccess: () => {
      toast.success("Risk weights published");
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => toast.error(error.message || "Could not publish risk weights"),
  });
  const restore = useMutation({
    mutationFn: ({ version, note }: { version: number; note: string }) => restoreRiskWeightVersion(version, note, token),
    onSuccess: () => {
      toast.success("Risk weight version restored");
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => toast.error(error.message || "Could not restore risk weights"),
  });

  return { ...query, preview, publish, restore };
}

export function useDiscountRates() {
  const { address, jwt } = useAuth();
  const token = jwt ?? "";
  const queryClient = useQueryClient();
  const queryKey = queryKeys.admin.discountRates(address);

  const query = useQuery({
    queryKey,
    queryFn: () => fetchDiscountRates(token),
    enabled: Boolean(token),
    retry: false,
  });
  const update = useMutation({
    mutationFn: (input: { rates: DiscountRateValue[]; effective_from: string; note: string }) =>
      updateDiscountRates(input, token),
    onSuccess: () => {
      toast.success("Discount rate schedule saved");
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => toast.error(error.message || "Could not save discount rates"),
  });
  const preview = useMutation({
    mutationFn: (input: { amount: number; risk_tier: string; tenor_days: number; rates: DiscountRateValue[] }) =>
      previewDiscountQuote(input, token),
  });

  return { ...query, update, preview };
}

export function usePayoutAttempts(filters: { status: "failed" | "pending" }) {
  const { jwt } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.admin.payoutAttempts(filters.status),
    queryFn: ({ pageParam }) => fetchPayoutAttempts({ ...filters, cursor: pageParam as string | undefined }, jwt ?? ""),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function useUnmatchedPayments() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = queryKeys.admin.unmatchedPayments;
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchUnmatchedPayments(pageParam as string | undefined, jwt ?? ""),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(jwt),
    retry: false,
  });
  const match = useMutation({
    mutationFn: ({ paymentId, invoiceId }: { paymentId: string; invoiceId: string }) =>
      matchUnmatchedPayment(paymentId, invoiceId, jwt ?? ""),
    onSuccess: () => {
      toast.success("Payment matched to invoice");
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.payoutAttemptsAll });
    },
    onError: (error: Error) => toast.error(error.message || "Could not match payment"),
  });
  return { ...query, match };
}

export function usePayoutRetryPreview() {
  const { jwt } = useAuth();
  return useMutation({
    mutationFn: (attemptId: string) => previewPayoutRetry(attemptId, jwt ?? ""),
    onError: (error: Error) => toast.error(error.message || "Could not preview retry fee"),
  });
}

export function useRetryPayoutAttempt() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (attemptId: string) => retryPayoutAttempt(attemptId, jwt ?? ""),
    onSuccess: () => {
      toast.success("Payout retry submitted");
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.payoutAttemptsAll });
    },
    onError: (error: Error) => toast.error(error.message || "Could not retry payout"),
  });
}

export function useSuspiciousInvoices(filters: {
  signal_type?: SuspiciousSignalType;
  status?: SuspiciousReviewStatus;
}) {
  const { jwt } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.admin.suspiciousInvoices(filters.signal_type ?? "all", filters.status ?? "all"),
    queryFn: ({ pageParam }) => fetchSuspiciousInvoices({ ...filters, cursor: pageParam as string | undefined }, jwt ?? ""),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function useReviewSuspiciousInvoice(filters: {
  signal_type?: SuspiciousSignalType;
  status?: SuspiciousReviewStatus;
}) {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: "hold" | "release" | "reject"; note: string }) =>
      reviewSuspiciousInvoice(id, action, note, jwt ?? ""),
    onSuccess: (result) => {
      toast.success(result.issuer_notified ? "Review action saved and issuer notified" : "Review action saved");
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.suspiciousInvoicesAll });
    },
    onError: (error: Error) => toast.error(error.message || "Could not save review action"),
  });
}
