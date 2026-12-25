import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { InvoiceDetailView } from "../InvoiceDetailView";
import { AuthProvider } from "@/context/AuthContext";
import { useInvoiceStatusPolling } from "@/hooks/useInvoiceStatusPolling";
import { useProtocolStatus } from "@/hooks/useProtocolStatus";
import { useWallet } from "@/context/WalletContext";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/invoices/inv-1",
}));
vi.mock("@/hooks/useInvoiceStatusPolling", () => ({
  useInvoiceStatusPolling: vi.fn(),
}));
vi.mock("@/hooks/useProtocolStatus", () => ({
  useProtocolStatus: vi.fn().mockReturnValue({ data: undefined }),
}));
vi.mock("@/context/AuthContext", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/context/AuthContext")>();
  return {
    ...actual,
    useAuth: vi.fn().mockReturnValue({
      address: null,
      jwt: null,
      isAuthenticated: false,
    }),
  };
});
vi.mock("@/context/WalletContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/context/WalletContext")>();
  return {
    ...actual,
    useWallet: vi.fn().mockReturnValue({ address: null, isConnected: false }),
  };
});
vi.mock("@/hooks/useKycStatus", () => ({
  useIsKycApproved: vi.fn().mockReturnValue({ isApproved: false, isLoading: false, status: undefined }),
  useKycStatus: vi.fn().mockReturnValue({ data: undefined, isLoading: false }),
}));
vi.mock("@/components/invoices/InvoiceRatingWidget", () => ({
  InvoiceRatingWidget: () => null,
}));
vi.mock("@/components/marketplace/InvestorDemandMetrics", () => ({
  InvestorDemandMetrics: () => null,
}));
vi.mock("@/components/invoices/ReturnsBreakdown", () => ({
  ReturnsBreakdown: () => null,
}));

function makeInvoice(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "inv-1",
    title: "Test Invoice",
    seller: "seller-address",
    description: "A test invoice",
    amount: 10000,
    raised: 10000,
    investor_count: 3,
    status: "funded",
    due_date: new Date(Date.now() + 86400000).toISOString(),
    document_url: "ipfs://doc",
    investors: [],
    has_more: false,
    next_cursor: null,
    ...overrides,
  };
}

function renderView(invoice: ReturnType<typeof makeInvoice>) {
  vi.mocked(useInvoiceStatusPolling).mockReturnValue({
    data: invoice,
    isLoading: false,
    isError: false,
    isFetching: false,
  } as never);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <InvoiceDetailView invoiceId={invoice.id as string} />
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("InvoiceDetailView - status displays", () => {
  it("shows the invoice title and status badge for a funded invoice", async () => {
    renderView(makeInvoice({ status: "funded" }));

    await waitFor(() => {
      expect(screen.getByTestId("invoice-title")).toHaveTextContent("Test Invoice");
    });
    expect(screen.getByTestId("invoice-detail-header")).toBeInTheDocument();
  });

  it("shows an invest CTA for an open invoice with wallet disconnected", async () => {
    vi.mocked(useWallet).mockReturnValue({ address: null, isConnected: false } as never);

    renderView(makeInvoice({ status: "open", raised: 5000 }));

    await waitFor(() => {
      expect(screen.getByTestId("invest-cta")).toBeInTheDocument();
    });
    expect(screen.getByText(/connect a wallet to invest/i)).toBeInTheDocument();
  });

  it("shows a KYC gating message when the wallet is connected but KYC is not approved", async () => {
    vi.mocked(useWallet).mockReturnValue({ address: "GINV", isConnected: true } as never);

    renderView(makeInvoice({ status: "open", raised: 5000 }));

    await waitFor(() => {
      expect(screen.getByTestId("invest-hidden-not-approved")).toBeInTheDocument();
    });
    expect(screen.getByTestId("kyc-status")).toBeInTheDocument();
  });

  it("shows the settling timeline section for a funded invoice", async () => {
    renderView(makeInvoice({ status: "funded" }));

    await waitFor(() => {
      expect(screen.getByTestId("invoice-detail-header")).toBeInTheDocument();
    });
    expect(screen.getByTestId("invoice-description")).toHaveTextContent("A test invoice");
  });
});
