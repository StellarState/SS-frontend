"use client";

import { useRef } from "react";
import { API_BASE } from "@/lib/api/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PORTFOLIO_QUERY_KEY } from "./usePortfolio";
import { useOptionalAuth } from "@/context/AuthContext";
import { IdempotentAction, idempotencyHeaders } from "@/lib/idempotency";
import { queryKeys } from "@/lib/queryKeys";


/**
 * Duplicate-submission guard for claim actions (#880): rapid clicks send
 * one request, a retry after failure reuses the same idempotency key, and
 * the guard always releases so controls recover.
 */
function useClaimAction() {
  const actionRef = useRef<IdempotentAction | null>(null);
  if (!actionRef.current) actionRef.current = new IdempotentAction();
  return actionRef.current;
}

export interface ClaimableSettlement {
  invoice_id: string;
  invoice_title: string;
  invested_amount: number;
  return_amount: number;
  net_profit: number;
  settled_at: string;
  tx_hash?: string;
  fractions_held?: number;
  principal_returned?: number;
  yield_earned?: number;
  fees_deducted?: number;
  net_return?: number;
  invoice_type?: string;
  investor_address?: string;
  claim_eligible?: boolean;
  ineligibility_reason?: string | null;
}

export interface ClaimedHistory {
  invoice_id: string;
  invoice_title: string;
  invested_amount: number;
  claimed_amount: number;
  claimed_at: string;
  tx_hash: string;
  settled_at?: string;
  fractions_held?: number;
  principal_returned?: number;
  yield_earned?: number;
  fees_deducted?: number;
  net_return?: number;
  invoice_type?: string;
  investor_address?: string;
  claimed_by?: string | null;
  claim_result?: "success" | "failed";
  operator_address?: string | null;
}

export interface SettlementResponse {
  claimable: ClaimableSettlement[];
  claimed_history: ClaimedHistory[];
  total_claimable: number;
  total_claimed: number;
}

async function fetchSettlements(): Promise<SettlementResponse> {
  const res = await fetch(`${API_BASE}/investor/settlements`);
  if (!res.ok) throw new Error("Failed to fetch settlements");
  return res.json();
}

async function claimSettlement(
  invoiceId: string,
  idempotencyKey: string,
): Promise<{ tx_hash: string }> {
  const res = await fetch(`${API_BASE}/investor/settlements/${invoiceId}/claim`, {
    method: "POST",
    headers: idempotencyHeaders(idempotencyKey),
  });
  if (!res.ok) throw new Error("Failed to claim settlement");
  return res.json();
}

async function batchClaimSettlements(
  invoiceIds: string[],
  idempotencyKey: string,
): Promise<{ tx_hashes: string[] }> {
  const res = await fetch(`${API_BASE}/investor/settlements/batch-claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...idempotencyHeaders(idempotencyKey) },
    body: JSON.stringify({ invoice_ids: invoiceIds }),
  });
  if (!res.ok) throw new Error("Failed to batch claim settlements");
  return res.json();
}

export function useSettlements() {
  return useQuery({
    queryKey: queryKeys.settlements.all,
    queryFn: fetchSettlements,
    staleTime: 30_000,
  });
}

/**
 * Operator queue contract: the backend returns only claims delegated to the
 * authenticated operator and revalidates delegation when each claim is sent.
 */
export function useDelegatedSettlements(enabled: boolean) {
  const auth = useOptionalAuth();
  const address = auth?.address ?? null;
  const token = auth?.jwt ?? null;

  return useQuery({
    queryKey: queryKeys.settlements.operator(address),
    enabled: enabled && Boolean(address && token),
    queryFn: async (): Promise<SettlementResponse> => {
      const res = await fetch(
        `${API_BASE}/operators/${encodeURIComponent(address!)}/settlements`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!res.ok) throw new Error("Failed to fetch delegated settlements");
      return res.json();
    },
    staleTime: 15_000,
  });
}

export function useDelegatedClaimSettlement() {
  const queryClient = useQueryClient();
  const auth = useOptionalAuth();
  const action = useClaimAction();

  return useMutation({
    mutationFn: ({ invoiceId, investorAddress }: { invoiceId: string; investorAddress: string }) =>
      action.run(`delegated-claim:${invoiceId}:${investorAddress}`, async (idempotencyKey) => {
      if (!auth?.address || !auth.jwt) throw new Error("Authenticate as an approved operator first");
      const res = await fetch(
        `${API_BASE}/operators/${encodeURIComponent(auth.address)}/settlements/${encodeURIComponent(invoiceId)}/claim`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${auth.jwt}`,
            ...idempotencyHeaders(idempotencyKey),
          },
          body: JSON.stringify({ investor_address: investorAddress }),
        },
      );
      if (!res.ok) throw new Error("Delegated claim was rejected by the settlement service");
      return res.json();
      }),
    onSuccess: () => {
      toast.success("Delegated settlement claimed");
      queryClient.invalidateQueries({ queryKey: queryKeys.settlements.operator(auth?.address) });
      queryClient.invalidateQueries({ queryKey: queryKeys.settlements.all });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to claim delegated settlement"),
  });
}

export function useBatchDelegatedClaimSettlement() {
  const queryClient = useQueryClient();
  const auth = useOptionalAuth();
  const action = useClaimAction();

  return useMutation({
    mutationFn: (claims: Array<{ invoice_id: string; investor_address: string }>) =>
      action.run(`delegated-batch-claim:${JSON.stringify(claims)}`, async (idempotencyKey) => {
      if (!auth?.address || !auth.jwt) throw new Error("Authenticate as an approved operator first");
      const res = await fetch(
        `${API_BASE}/operators/${encodeURIComponent(auth.address)}/settlements/batch-claim`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${auth.jwt}`,
            ...idempotencyHeaders(idempotencyKey),
          },
          body: JSON.stringify({ claims }),
        },
      );
      if (!res.ok) throw new Error("Delegated batch claim was rejected by the settlement service");
      return res.json();
      }),
    onSuccess: () => {
      toast.success("Delegated settlements claimed");
      queryClient.invalidateQueries({ queryKey: queryKeys.settlements.operator(auth?.address) });
      queryClient.invalidateQueries({ queryKey: queryKeys.settlements.all });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to batch claim delegated settlements"),
  });
}

export function useClaimSettlement() {
  const queryClient = useQueryClient();
  const action = useClaimAction();

  return useMutation({
    mutationFn: (invoiceId: string) =>
      action.run(`claim:${invoiceId}`, (idempotencyKey) =>
        claimSettlement(invoiceId, idempotencyKey),
      ),
    onSuccess: (_data, invoiceId) => {
      toast.success("Settlement claimed successfully");
      queryClient.invalidateQueries({ queryKey: queryKeys.settlements.all });
      queryClient.invalidateQueries({ queryKey: PORTFOLIO_QUERY_KEY });
    },
    onError: () => {
      toast.error("Failed to claim settlement");
    },
  });
}

export function useBatchClaimSettlement() {
  const queryClient = useQueryClient();
  const action = useClaimAction();

  return useMutation({
    mutationFn: (invoiceIds: string[]) =>
      action.run(`batch-claim:${JSON.stringify(invoiceIds)}`, (idempotencyKey) =>
        batchClaimSettlements(invoiceIds, idempotencyKey),
      ),
    onSuccess: () => {
      toast.success("All settlements claimed successfully");
      queryClient.invalidateQueries({ queryKey: queryKeys.settlements.all });
      queryClient.invalidateQueries({ queryKey: PORTFOLIO_QUERY_KEY });
    },
    onError: () => {
      toast.error("Failed to batch claim settlements");
    },
  });
}
