"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  approvePartialSettlement,
  createCovenantProposal,
  fetchCovenantBreaches,
  fetchInvoiceInsurance,
  fetchPartialSettlements,
  previewPartialSettlement,
  proposePartialSettlement,
  submitInsuranceClaim,
  voteOnCovenantProposal,
  type PartialSettlementInput,
} from "@/lib/api/protectionFlows";
import { queryKeys } from "@/lib/queryKeys";

export const invoiceInsuranceQueryKey = (invoiceId: string) => queryKeys.invoice.insurance(invoiceId);
export const PARTIAL_SETTLEMENTS_QUERY_KEY = queryKeys.issuer.partialSettlements;
export const COVENANT_BREACHES_QUERY_KEY = queryKeys.issuer.covenantBreaches;

export function useInvoiceInsurance(invoiceId: string) {
  const { jwt } = useAuth();
  return useQuery({
    queryKey: invoiceInsuranceQueryKey(invoiceId),
    queryFn: () => fetchInvoiceInsurance(invoiceId, jwt ?? undefined),
    enabled: Boolean(invoiceId),
    refetchInterval: (query) => query.state.data?.claims.some((claim) => claim.status === "submitted" || claim.status === "reviewing") ? 30_000 : false,
    retry: false,
  });
}

export function useSubmitInsuranceClaim(invoiceId: string) {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { incident_date: string; description: string; signed_evidence: File; signed_evidence_confirmed: true }) =>
      submitInsuranceClaim(invoiceId, input, jwt ?? undefined),
    onSuccess: () => {
      toast.success("Insurance claim submitted");
      queryClient.invalidateQueries({ queryKey: invoiceInsuranceQueryKey(invoiceId) });
    },
    onError: (error: Error) => toast.error(error.message || "Could not submit insurance claim"),
  });
}

export function usePartialSettlements() {
  const { jwt } = useAuth();
  return useQuery({
    queryKey: PARTIAL_SETTLEMENTS_QUERY_KEY,
    queryFn: () => fetchPartialSettlements(jwt ?? ""),
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function usePartialSettlementPreview() {
  const { jwt } = useAuth();
  return useMutation({
    mutationFn: (input: PartialSettlementInput) => previewPartialSettlement(input, jwt ?? ""),
    onError: (error: Error) => toast.error(error.message || "Could not preview payment allocation"),
  });
}

export function useProposePartialSettlement() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PartialSettlementInput) => proposePartialSettlement(input, jwt ?? ""),
    onSuccess: () => {
      toast.success("Allocation proposal submitted for approval");
      queryClient.invalidateQueries({ queryKey: PARTIAL_SETTLEMENTS_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Could not propose allocation"),
  });
}

export function useApprovePartialSettlement() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (proposalId: string) => approvePartialSettlement(proposalId, jwt ?? ""),
    onSuccess: () => {
      toast.success("Partial settlement approved");
      queryClient.invalidateQueries({ queryKey: PARTIAL_SETTLEMENTS_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Could not approve allocation"),
  });
}

export function useCovenantBreaches() {
  const { jwt } = useAuth();
  return useQuery({
    queryKey: COVENANT_BREACHES_QUERY_KEY,
    queryFn: () => fetchCovenantBreaches(jwt ?? ""),
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function useCreateCovenantProposal(breachId: string) {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { action: "waiver" | "extension" | "restructuring"; proposed_terms: string; evidence: File }) =>
      createCovenantProposal(breachId, input, jwt ?? ""),
    onSuccess: () => {
      toast.success("Cure proposal submitted");
      queryClient.invalidateQueries({ queryKey: COVENANT_BREACHES_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Could not submit cure proposal"),
  });
}

export function useVoteOnCovenantProposal() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ proposalId, vote }: { proposalId: string; vote: "approve" | "reject" }) =>
      voteOnCovenantProposal(proposalId, vote, jwt ?? ""),
    onSuccess: () => {
      toast.success("Covenant vote recorded");
      queryClient.invalidateQueries({ queryKey: COVENANT_BREACHES_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Could not record covenant vote"),
  });
}
