"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchSellerDashboard } from "@/lib/api/issuer";
import { fetchSellerKycStatus } from "@/lib/api/kyc";
import { queryKeys } from "@/lib/queryKeys";
import { useSessionAccount } from "@/hooks/useSessionAccount";

export const SELLER_DASHBOARD_QUERY_KEY = queryKeys.issuer.sellerDashboardAll;
export const SELLER_KYC_STATUS_QUERY_KEY = queryKeys.issuer.sellerKycStatusAll;

export function useSellerDashboard() {
  const account = useSessionAccount();
  return useQuery({
    queryKey: queryKeys.issuer.sellerDashboard(account),
    queryFn: fetchSellerDashboard,
    staleTime: 60 * 1000, // 60 seconds - serve cached data without skeleton on repeat visits
    gcTime: 5 * 60 * 1000, // 5 minutes - keep data in memory for garbage collection
  });
}

export function useSellerKycStatus() {
  const account = useSessionAccount();
  return useQuery({
    queryKey: queryKeys.issuer.sellerKycStatus(account),
    queryFn: () => fetchSellerKycStatus(),
    refetchInterval: 30 * 1000,
  });
}
