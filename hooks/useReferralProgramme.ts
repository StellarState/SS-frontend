"use client";

import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchAttributedReferrals,
  fetchReferralCode,
  regenerateReferralCode,
} from "@/lib/api/referrals";
import {
  type AttributedReferral,
  calculateReferralDashboardMetrics,
  processRewardReversal,
} from "@/lib/referralAttribution";

interface ReferralData {
  referralCode: string;
  referrals: AttributedReferral[];
}

const referralProgrammeKey = (wallet: string | null) =>
  ["referral-programme", wallet] as const;

export function useReferralProgramme(wallet: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery<ReferralData>({
    queryKey: referralProgrammeKey(wallet),
    enabled: true,
    queryFn: async () => {
      if (!wallet) {
        return { referralCode: "", referrals: [] };
      }
      const [codeRecord, attributed] = await Promise.all([
        fetchReferralCode(wallet),
        fetchAttributedReferrals(wallet),
      ]);
      return { referralCode: codeRecord.code, referrals: attributed };
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: async () => {
      if (!wallet) throw new Error("Wallet not connected");
      const record = await regenerateReferralCode(wallet);
      return record.code;
    },
    onSuccess: (code) => {
      queryClient.setQueryData<ReferralData>(referralProgrammeKey(wallet), (prev) => ({
        referralCode: code,
        referrals: prev?.referrals ?? [],
      }));
    },
  });

  const referralCode = query.data?.referralCode ?? "";
  const referrals = query.data?.referrals ?? [];

  const metrics = useMemo(
    () => calculateReferralDashboardMetrics(referrals),
    [referrals]
  );

  const load = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: referralProgrammeKey(wallet) });
  }, [queryClient, wallet]);

  const regenerateCode = useCallback(async (): Promise<string> => {
    try {
      const code = await regenerateMutation.mutateAsync();
      return code;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to regenerate code";
      throw err instanceof Error ? err : new Error(message);
    }
  }, [regenerateMutation]);

  const addReferral = useCallback((referral: AttributedReferral) => {
    queryClient.setQueryData<ReferralData>(referralProgrammeKey(wallet), (prev) => ({
      referralCode: prev?.referralCode ?? "",
      referrals: [referral, ...(prev?.referrals ?? [])],
    }));
  }, [queryClient, wallet]);

  const reverseReward = useCallback((id: string, reason: string) => {
    queryClient.setQueryData<ReferralData>(referralProgrammeKey(wallet), (prev) => ({
      referralCode: prev?.referralCode ?? "",
      referrals: (prev?.referrals ?? []).map((r) =>
        r.id === id ? processRewardReversal(r, reason) : r
      ),
    }));
  }, [queryClient, wallet]);

  return {
    referralCode,
    referrals,
    metrics,
    isLoading: query.isLoading || query.isFetching,
    error:
      (query.error instanceof Error ? query.error.message : query.error ? String(query.error) : null) ||
      (regenerateMutation.error instanceof Error
        ? regenerateMutation.error.message
        : regenerateMutation.error
        ? String(regenerateMutation.error)
        : null),
    isRegenerating: regenerateMutation.isPending,
    regenerateCode,
    addReferral,
    reverseReward,
    reload: load,
  };
}
