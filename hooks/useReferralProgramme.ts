"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

export function useReferralProgramme(wallet: string | null) {
  const [referralCode, setReferralCode] = useState<string>("");
  const [referrals, setReferrals] = useState<AttributedReferral[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);

  const load = useCallback(async () => {
    if (!wallet) {
      setReferralCode("");
      setReferrals([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const [codeRecord, attributed] = await Promise.all([
        fetchReferralCode(wallet),
        fetchAttributedReferrals(wallet),
      ]);
      setReferralCode(codeRecord.code);
      setReferrals(attributed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load referral data");
      setReferralCode("");
      setReferrals([]);
    } finally {
      setIsLoading(false);
    }
  }, [wallet]);

  useEffect(() => {
    void load();
  }, [load]);

  const regenerateCode = useCallback(async (): Promise<string> => {
    if (!wallet) throw new Error("Wallet not connected");
    setIsRegenerating(true);
    setError(null);
    try {
      const record = await regenerateReferralCode(wallet);
      setReferralCode(record.code);
      return record.code;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to regenerate code";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setIsRegenerating(false);
    }
  }, [wallet]);

  const addReferral = useCallback((referral: AttributedReferral) => {
    setReferrals((prev) => [referral, ...prev]);
  }, []);

  const reverseReward = useCallback((id: string, reason: string) => {
    setReferrals((prev) =>
      prev.map((r) => (r.id === id ? processRewardReversal(r, reason) : r))
    );
  }, []);

  const metrics = useMemo(
    () => calculateReferralDashboardMetrics(referrals),
    [referrals]
  );

  return {
    referralCode,
    referrals,
    metrics,
    isLoading,
    error,
    isRegenerating,
    regenerateCode,
    addReferral,
    reverseReward,
    reload: load,
  };
}
