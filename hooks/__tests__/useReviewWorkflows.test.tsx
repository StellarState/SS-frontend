import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useCreateNegotiatedOffer } from "@/hooks/useReviewWorkflows";

const { mockCreateIntent, mockSubmitSigned, mockSigner, mockGetWalletSigner, mockAuthAddress, mockWalletSession } = vi.hoisted(() => ({
  mockCreateIntent: vi.fn(),
  mockSubmitSigned: vi.fn(),
  mockSigner: vi.fn(),
  mockGetWalletSigner: vi.fn(),
  mockAuthAddress: { current: "GUSER" },
  mockWalletSession: { current: { address: "GUSER", wallet: "freighter", network: "testnet", isConnected: true } },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ address: mockAuthAddress.current, jwt: "user-jwt" }) }));
vi.mock("@/context/WalletContext", () => ({ useWallet: () => mockWalletSession.current }));
vi.mock("@/lib/stellar/trustline", () => ({ getWalletSigner: mockGetWalletSigner }));
vi.mock("@/lib/api/reviewWorkflows", () => ({
  createOfferIntent: mockCreateIntent,
  submitSignedOffer: mockSubmitSigned,
  createOfferAcceptanceIntent: vi.fn(),
  submitSignedOfferAcceptance: vi.fn(),
  fetchNegotiatedOffers: vi.fn(),
  fetchOfferQuote: vi.fn(),
  rejectNegotiatedOffer: vi.fn(),
  cancelNegotiatedOffer: vi.fn(),
  fetchUnderwriterProfile: vi.fn(),
  updateUnderwriterFollow: vi.fn(),
  fetchScreeningQueue: vi.fn(),
  reviewScreeningMatch: vi.fn(),
  fetchAdminDisputes: vi.fn(),
  actOnAdminDispute: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthAddress.current = "GUSER";
  mockWalletSession.current = { address: "GUSER", wallet: "freighter", network: "testnet", isConnected: true };
  mockCreateIntent.mockResolvedValue({ offer_id: "offer-1", unsigned_xdr: "unsigned-xdr", network: "testnet" });
  mockSigner.mockResolvedValue("signed-xdr");
  mockGetWalletSigner.mockReturnValue({ signTransaction: mockSigner });
  mockSubmitSigned.mockResolvedValue({ id: "offer-1" });
});

describe("useCreateNegotiatedOffer", () => {
  it("submits only the wallet-signed offer transaction", async () => {
    const { result } = renderHook(() => useCreateNegotiatedOffer(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ invoice_id: "inv-1", side: "buy", price_per_fraction: 10, quantity: 2, expires_at: "2026-12-20T00:00:00.000Z" });
    });
    expect(mockSigner).toHaveBeenCalledWith("unsigned-xdr");
    expect(mockSubmitSigned).toHaveBeenCalledWith("offer-1", "signed-xdr", "user-jwt");
  });

  it("refuses an offer intent built for a different wallet network", async () => {
    mockCreateIntent.mockResolvedValue({ offer_id: "offer-1", unsigned_xdr: "unsigned-xdr", network: "mainnet" });
    const { result } = renderHook(() => useCreateNegotiatedOffer(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ invoice_id: "inv-1", side: "buy", price_per_fraction: 10, quantity: 2, expires_at: "2026-12-20T00:00:00.000Z" })).rejects.toThrow(/network/i);
    });
    expect(mockSigner).not.toHaveBeenCalled();
    expect(mockSubmitSigned).not.toHaveBeenCalled();
  });
});
