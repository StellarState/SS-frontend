"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchOnboardingBonus, type OnboardingBonus } from "@/lib/api/account";
import { useWallet } from "@/context/WalletContext";
import { queryKeys } from "@/lib/queryKeys";

export const ONBOARDING_BONUS_QUERY_KEY = queryKeys.investor.onboardingBonusAll;

/** Onboarding bonus status for the connected wallet (#529); idle when disconnected. */
export function useOnboardingBonus() {
  const { address, isConnected } = useWallet();

  return useQuery<OnboardingBonus | null>({
    queryKey: queryKeys.investor.onboardingBonus(address),
    queryFn: () => fetchOnboardingBonus(address as string),
    enabled: isConnected && Boolean(address),
    staleTime: 30 * 1000,
  });
}
