"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchNettingAgreements } from "@/lib/api/restructure";
import { useAuth } from "./useAuth";
import { queryKeys } from "@/lib/queryKeys";

export const NETTING_AGREEMENTS_QUERY_KEY = queryKeys.issuer.nettingAgreements;

/** Issuer's netting agreements for issue #595. */
export function useNettingAgreements() {
  const { jwt } = useAuth();

  return useQuery({
    queryKey: NETTING_AGREEMENTS_QUERY_KEY,
    queryFn: () => fetchNettingAgreements(jwt ?? undefined),
    enabled: Boolean(jwt),
    refetchOnWindowFocus: false,
  });
}
