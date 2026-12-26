"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchVaultReconciliation } from "@/lib/api/restructure";
import { useAuth } from "./useAuth";
import { queryKeys } from "@/lib/queryKeys";

export const VAULT_RECONCILIATION_QUERY_KEY = queryKeys.admin.vaultReconciliation;

/** Vault snapshot plus contract balance for the admin reconciliation view (#596). */
export function useVaultReconciliation() {
  const { jwt } = useAuth();

  return useQuery({
    queryKey: VAULT_RECONCILIATION_QUERY_KEY,
    queryFn: () => fetchVaultReconciliation(jwt ?? undefined),
    enabled: Boolean(jwt),
    refetchOnWindowFocus: false,
  });
}
