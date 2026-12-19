import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OfferNegotiationPage } from "../OfferNegotiationPage";

const { mockCreate, mockOffers, mockQuote, mockAccept, mockReject, mockCancel } = vi.hoisted(() => ({
  mockCreate: vi.fn(), mockOffers: vi.fn(), mockQuote: vi.fn(), mockAccept: vi.fn(), mockReject: vi.fn(), mockCancel: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ address: "GUSER", jwt: "user-jwt" }) }));
vi.mock("@/context/WalletContext", () => ({ useWallet: () => ({ address: "GUSER", wallet: "freighter", network: "testnet", isConnected: true, truncatedAddress: "GUSE...USER" }) }));
vi.mock("@/hooks/useReviewWorkflows", () => ({
  useNegotiatedOffers: ({ direction }: { direction: string }) => mockOffers(direction),
  useOfferQuote: () => mockQuote(),
  useCreateNegotiatedOffer: () => ({ mutate: mockCreate, isPending: false, error: null }),
  useAcceptNegotiatedOffer: () => ({ mutate: mockAccept, isPending: false }),
  useRejectNegotiatedOffer: () => ({ mutate: mockReject, isPending: false, error: null }),
  useCancelNegotiatedOffer: () => ({ mutate: mockCancel, isPending: false }),
}));

const offer = { id: "offer-1", invoice_id: "inv-1", invoice_title: "Acme invoice", side: "buy" as const, direction: "incoming" as const, creator: "GSELLER", counterparty: "GUSER", price_per_fraction: 12, fair_value_per_fraction: 10, quantity: 3, expires_at: new Date(Date.now() + 86_400_000).toISOString(), status: "pending" as const, created_at: new Date().toISOString(), note: "" };

beforeEach(() => {
  vi.clearAllMocks();
  mockCreate.mockResolvedValue({ id: "created" });
  mockQuote.mockReturnValue({ data: { fair_value_per_fraction: 10, available_quantity: 8, maturity_date: "2027-01-01" }, isLoading: false, error: null });
  mockOffers.mockImplementation((direction: string) => ({ data: direction === "incoming" ? [offer] : [], isLoading: false, error: null }));
});

describe("OfferNegotiationPage", () => {
  it("creates a constrained offer after entering terms", () => {
    render(<OfferNegotiationPage />);
    fireEvent.change(screen.getByTestId("offer-invoice-id"), { target: { value: "inv-1" } });
    fireEvent.change(screen.getByTestId("offer-price"), { target: { value: "12" } });
    fireEvent.change(screen.getByTestId("offer-quantity"), { target: { value: "3" } });
    fireEvent.change(screen.getByTestId("offer-expiry"), { target: { value: new Date(Date.now() + 86_400_000).toISOString().slice(0, 16) } });
    fireEvent.click(screen.getByTestId("create-signed-offer"));
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ invoice_id: "inv-1", price_per_fraction: 12, quantity: 3 }));
  });

  it("requires a rejection note and retains the rejection action", () => {
    render(<OfferNegotiationPage />);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    const confirm = screen.getByTestId("confirm-offer-reject");
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId("offer-reject-note"), { target: { value: "Price terms not acceptable" } });
    fireEvent.click(confirm);
    expect(mockReject).toHaveBeenCalledWith({ offerId: "offer-1", note: "Price terms not acceptable" }, expect.any(Object));
  });

  it("does not offer actions for expired offers", () => {
    mockOffers.mockReturnValue({ data: [{ ...offer, expires_at: "2020-01-01T00:00:00.000Z" }], isLoading: false, error: null });
    render(<OfferNegotiationPage />);
    expect(screen.getByTestId("negotiated-offer-offer-1")).toHaveTextContent("expired · syncing");
    expect(screen.queryByTestId("accept-offer-offer-1")).not.toBeInTheDocument();
  });
});
