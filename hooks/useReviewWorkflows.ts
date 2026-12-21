"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useWallet } from "@/context/WalletContext";
import { getWalletSigner } from "@/lib/stellar/trustline";
import {
  actOnAdminDispute,
  cancelNegotiatedOffer,
  createOfferAcceptanceIntent,
  createOfferIntent,
  fetchAdminDisputes,
  fetchNegotiatedOffers,
  fetchOfferQuote,
  fetchScreeningQueue,
  fetchUnderwriterProfile,
  rejectNegotiatedOffer,
  reviewScreeningMatch,
  submitSignedOffer,
  submitSignedOfferAcceptance,
  updateUnderwriterFollow,
  type DisputeStatus,
  type NegotiatedOfferStatus,
  type ScreeningStatus,
} from "@/lib/api/reviewWorkflows";
import { queryKeys } from "@/lib/queryKeys";

export const SCREENING_QUERY_KEY = queryKeys.admin.screeningAll;
export const ADMIN_DISPUTES_QUERY_KEY = queryKeys.admin.disputesAll;
export const NEGOTIATED_OFFERS_QUERY_KEY = queryKeys.secondaryMarket.negotiatedOffersAll;
export const underwriterProfileQueryKey = (address: string, viewer?: string | null) => queryKeys.account.underwriterProfile(address, viewer);

export function useScreeningQueue(filters: { status: ScreeningStatus }) {
  const { address, jwt } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.admin.screening(filters.status, address),
    queryFn: ({ pageParam }) => fetchScreeningQueue({ ...filters, cursor: pageParam as string | undefined }, jwt ?? ""),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function useReviewScreeningMatch(status: ScreeningStatus) {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: "clear" | "confirm"; note: string }) => reviewScreeningMatch(id, decision, note, jwt ?? ""),
    onSuccess: () => {
      toast.success("Screening decision recorded");
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.screeningByStatus(status) });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.auditLog });
    },
    onError: (error: Error) => toast.error(error.message || "Could not record screening decision"),
  });
}

export function useAdminDisputes(filters: { status?: DisputeStatus; age?: "under_sla" | "over_sla"; invoice_id?: string }) {
  const { address, jwt } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.admin.disputes(filters.status ?? "all", filters.age ?? "all", filters.invoice_id ?? "", address),
    queryFn: ({ pageParam }) => fetchAdminDisputes({ ...filters, cursor: pageParam as string | undefined }, jwt ?? ""),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor ?? undefined : undefined,
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function useAdminDisputeAction(filters: { status?: DisputeStatus; age?: "under_sla" | "over_sla"; invoice_id?: string }) {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, rationale }: { id: string; action: "assign_to_me" | "request_evidence" | "resolve" | "reject"; rationale: string }) => actOnAdminDispute(id, action, rationale, jwt ?? ""),
    onSuccess: (record) => {
      toast.success(`Dispute ${record.status.replaceAll("_", " ")}`);
      queryClient.invalidateQueries({ queryKey: ADMIN_DISPUTES_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Could not update dispute"),
    meta: { filters },
  });
}

async function signOfferIntent(intent: { offer_id: string; unsigned_xdr: string; network: "mainnet" | "testnet" }, wallet: ReturnType<typeof useWallet>["wallet"], network: ReturnType<typeof useWallet>["network"]): Promise<string> {
  if (!wallet || !network) throw new Error("Connect a signing wallet to bind this offer");
  if (intent.network !== network) throw new Error("Switch your wallet to the offer's network before signing");
  const signer = getWalletSigner(wallet);
  if (!signer) throw new Error("The connected wallet does not support transaction signing");
  const signedXdr = await signer.signTransaction(intent.unsigned_xdr);
  if (!signedXdr) throw new Error("Offer signature was cancelled");
  return signedXdr;
}

export function useNegotiatedOffers(filters: { direction: "incoming" | "outgoing"; status?: NegotiatedOfferStatus }) {
  const { jwt, address } = useAuth();
  return useQuery({
    queryKey: queryKeys.secondaryMarket.negotiatedOffers(filters.direction, filters.status ?? "all", address),
    queryFn: () => fetchNegotiatedOffers(filters, jwt ?? undefined),
    enabled: Boolean(jwt),
    retry: false,
  });
}

export function useOfferQuote(invoiceId: string) {
  const { jwt } = useAuth();
  return useQuery({
    queryKey: queryKeys.invoice.negotiatedOfferQuote(invoiceId),
    queryFn: () => fetchOfferQuote(invoiceId, jwt ?? undefined),
    enabled: Boolean(invoiceId),
    retry: false,
  });
}

export function useCreateNegotiatedOffer() {
  const { jwt, address } = useAuth();
  const walletSession = useWallet();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { invoice_id: string; side: "buy" | "sell"; counterparty?: string; price_per_fraction: number; quantity: number; expires_at: string; note?: string }) => {
      if (!address || walletSession.address !== address) throw new Error("Authenticate with the same wallet you will use to sign the offer");
      const intent = await createOfferIntent(input, jwt ?? "");
      const signedXdr = await signOfferIntent(intent, walletSession.wallet, walletSession.network);
      return submitSignedOffer(intent.offer_id, signedXdr, jwt ?? "");
    },
    onSuccess: () => {
      toast.success("Signed offer submitted");
      queryClient.invalidateQueries({ queryKey: NEGOTIATED_OFFERS_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Offer submission failed"),
  });
}

export function useAcceptNegotiatedOffer() {
  const { jwt, address } = useAuth();
  const walletSession = useWallet();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (offerId: string) => {
      if (!address || walletSession.address !== address) throw new Error("Authenticate with the same wallet you will use to sign the offer");
      const intent = await createOfferAcceptanceIntent(offerId, jwt ?? "");
      const signedXdr = await signOfferIntent(intent, walletSession.wallet, walletSession.network);
      return submitSignedOfferAcceptance(offerId, signedXdr, jwt ?? "");
    },
    onSuccess: () => {
      toast.success("Offer accepted with wallet signature");
      queryClient.invalidateQueries({ queryKey: NEGOTIATED_OFFERS_QUERY_KEY });
    },
    onError: (error: Error) => toast.error(error.message || "Offer acceptance failed"),
  });
}

export function useRejectNegotiatedOffer() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ offerId, note }: { offerId: string; note: string }) => rejectNegotiatedOffer(offerId, note, jwt ?? ""),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NEGOTIATED_OFFERS_QUERY_KEY }),
    onError: (error: Error) => toast.error(error.message || "Offer rejection failed"),
  });
}

export function useCancelNegotiatedOffer() {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (offerId: string) => cancelNegotiatedOffer(offerId, jwt ?? ""),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NEGOTIATED_OFFERS_QUERY_KEY }),
    onError: (error: Error) => toast.error(error.message || "Offer cancellation failed"),
  });
}

export function useUnderwriterProfile(address: string) {
  const { address: viewer } = useWallet();
  return useQuery({
    queryKey: underwriterProfileQueryKey(address, viewer),
    queryFn: () => fetchUnderwriterProfile(address, viewer),
    enabled: Boolean(address),
    retry: false,
    refetchInterval: 60_000,
  });
}

export function useFollowUnderwriter(address: string) {
  const { jwt } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { followed: boolean; alerts_enabled: boolean }) => updateUnderwriterFollow(address, input, jwt ?? ""),
    onSuccess: () => {
      toast.success("Underwriter follow settings updated");
      queryClient.invalidateQueries({ queryKey: queryKeys.account.underwriterProfileFor(address) });
    },
    onError: (error: Error) => toast.error(error.message || "Could not update follow settings"),
  });
}
