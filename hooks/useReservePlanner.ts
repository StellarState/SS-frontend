"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  deleteScheduledContribution,
  fetchScheduledContributions,
  saveScheduledContribution,
  type ScheduledContributionRecord,
} from "@/lib/api/dividends";
import type { ReserveObligationRecord } from "@/lib/api/investments";
import { fetchIssuerObligations } from "@/lib/api/issuer";
import { queryKeys } from "@/lib/queryKeys";

export function reservePlanQueryKey(issuerId: string | null) {
  return queryKeys.issuer.reservePlan(issuerId);
}

export function useReservePlan(issuerId: string | null | undefined) {
  const queryClient = useQueryClient();

  const obligationsQuery = useQuery<ReserveObligationRecord[]>({
    queryKey: queryKeys.issuer.reserveObligations(issuerId),
    queryFn: () => fetchIssuerObligations(issuerId as string),
    enabled: Boolean(issuerId),
    staleTime: 30 * 1000,
  });

  const contributionsQuery = useQuery<ScheduledContributionRecord[]>({
    queryKey: queryKeys.issuer.reserveContributions(issuerId),
    queryFn: () => fetchScheduledContributions(issuerId as string),
    enabled: Boolean(issuerId),
    staleTime: 30 * 1000,
  });

  const contributionsKey = queryKeys.issuer.reserveContributions(issuerId);

  const saveMutation = useMutation({
    mutationFn: (input: Omit<ScheduledContributionRecord, "id">) => {
      if (!issuerId) throw new Error("Issuer id is required");
      return saveScheduledContribution(issuerId, input);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: contributionsKey });
      const previous =
        queryClient.getQueryData<ScheduledContributionRecord[]>(contributionsKey);
      const optimistic: ScheduledContributionRecord = {
        ...input,
        id: `optimistic-${Date.now()}`,
      };
      queryClient.setQueryData<ScheduledContributionRecord[]>(
        contributionsKey,
        (old) => [...(old ?? []), optimistic],
      );
      return { previous };
    },
    onError: (_err, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(contributionsKey, context.previous);
      } else {
        void queryClient.invalidateQueries({ queryKey: contributionsKey });
      }
      toast.error("Couldn't save the scheduled contribution. Please try again.");
    },
    onSuccess: () => toast.success("Scheduled contribution saved"),
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: contributionsKey }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => {
      if (!issuerId) throw new Error("Issuer id is required");
      return deleteScheduledContribution(issuerId, id);
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: contributionsKey });
      const previous =
        queryClient.getQueryData<ScheduledContributionRecord[]>(contributionsKey);
      queryClient.setQueryData<ScheduledContributionRecord[]>(
        contributionsKey,
        (old) => (old ?? []).filter((c) => c.id !== id),
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(contributionsKey, context.previous);
      } else {
        void queryClient.invalidateQueries({ queryKey: contributionsKey });
      }
      toast.error("Couldn't delete the scheduled contribution. Please try again.");
    },
    onSuccess: () => toast.success("Scheduled contribution removed"),
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: contributionsKey }),
  });

  return {
    obligations: obligationsQuery.data ?? [],
    contributions: contributionsQuery.data ?? [],
    isLoading: obligationsQuery.isLoading || contributionsQuery.isLoading,
    isError: obligationsQuery.isError || contributionsQuery.isError,
    save: saveMutation,
    remove: deleteMutation,
  };
}
