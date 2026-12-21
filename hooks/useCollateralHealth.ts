"use client";

import { API_BASE } from "@/lib/api/shared";
/**
 * Collateral health query for issuer invoice positions (#644).
 *
 * Fetches `/api/invoices/{id}/collateral` returning ratio and band.
 */
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";


export const COLLATERAL_QUERY_KEY = (invoiceId: string) =>
  queryKeys.invoice.collateralHealth(invoiceId);

export interface CollateralHealth {
  required: number;
  posted: number;
  ratio: number;
  band: "safe" | "warning" | "critical";
  warning_ratio?: number | null;
  liquidation_ratio?: number | null;
  minimum_withdrawal_ratio?: number | null;
  top_up_sources?: Array<{
    id: string;
    label: string;
    available_amount?: number | null;
  }>;
}

async function fetchCollateralHealth(invoiceId: string): Promise<CollateralHealth> {
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/collateral`);
  if (!res.ok) throw new Error("Failed to fetch collateral health");
  return res.json();
}

export function useCollateralHealth(invoiceId: string) {
  return useQuery<CollateralHealth>({
    queryKey: COLLATERAL_QUERY_KEY(invoiceId),
    queryFn: () => fetchCollateralHealth(invoiceId),
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled: Boolean(invoiceId),
  });
}
