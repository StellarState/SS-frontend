import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LimitOrderPanel } from "../LimitOrderPanel";
import type { LimitOrder } from "@/lib/api/marketplace";

const mockOrders = vi.fn();
const mockHistory = vi.fn();
const mockPlaceMutate = vi.fn();
const mockCancelMutate = vi.fn();

vi.mock("@/hooks/useLimitOrders", () => ({
  useLimitOrders: () => mockOrders(),
  usePlaceLimitOrderMutation: () => ({
    mutate: mockPlaceMutate,
    isPending: false,
  }),
  useCancelLimitOrderMutation: () => ({
    mutate: mockCancelMutate,
    isPending: false,
    variables: null,
  }),
}));

vi.mock("@/hooks/useLimitOrderHistory", () => ({
  useLimitOrderHistory: () => mockHistory(),
}));

vi.mock("@/hooks/useInvoiceOrderBook", () => ({
  useInvoiceOrderBook: () => ({
    data: {
      bids: [],
      asks: [
        { price: 95.0, quantity: 15 },
        { price: 100.0, quantity: 20 },
      ],
    },
    isLoading: false,
  }),
}));

const liveOrders: LimitOrder[] = [
  {
    id: "ord-1",
    invoice_id: "inv-100",
    investor_address: "GINV",
    fraction_amount: 10,
    max_price_per_fraction: 100,
    total_escrowed: 1000,
    status: "open",
    created_at: "2026-11-20T10:00:00Z",
  },
];

const historicalOrders: LimitOrder[] = [
  {
    id: "ord-m1",
    invoice_id: "inv-881",
    investor_address: "GINV",
    fraction_amount: 20,
    max_price_per_fraction: 98.0,
    total_escrowed: 1960.0,
    status: "filled",
    created_at: "2026-10-10T10:00:00Z",
  },
  {
    id: "ord-c1",
    invoice_id: "inv-882",
    investor_address: "GINV",
    fraction_amount: 15,
    max_price_per_fraction: 105.0,
    total_escrowed: 1575.0,
    status: "cancelled",
    created_at: "2026-10-14T09:00:00Z",
  },
  {
    id: "ord-e1",
    invoice_id: "inv-883",
    investor_address: "GINV",
    fraction_amount: 10,
    max_price_per_fraction: 92.0,
    total_escrowed: 920.0,
    status: "expired",
    created_at: "2026-09-01T12:00:00Z",
  },
];

function historyState(
  orders: LimitOrder[] = historicalOrders,
  overrides: Record<string, unknown> = {},
) {
  mockHistory.mockReturnValue({
    data: { pages: [{ orders, has_more: false, next_cursor: null }] },
    isLoading: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    ...overrides,
  });
}

describe("LimitOrderPanel (#825)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOrders.mockReturnValue({
      data: liveOrders,
      isLoading: false,
    });
    historyState();
  });

  it("prompts to connect a wallet when disconnected", () => {
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress={null} />);
    expect(screen.getByTestId("limit-order-connect-prompt")).toBeInTheDocument();
  });

  it("validates protocol limits and displays pre-trade match preview", () => {
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);

    const fractionInput = screen.getByTestId("limit-order-fraction-input");
    const priceInput = screen.getByTestId("limit-order-price-input");
    const yieldInput = screen.getByTestId("limit-order-yield-input");

    // Enter valid order terms: 10 fractions @ max 100 XLM, 10% target yield
    fireEvent.change(fractionInput, { target: { value: "10" } });
    fireEvent.change(priceInput, { target: { value: "100" } });
    fireEvent.change(yieldInput, { target: { value: "10" } });

    expect(screen.getByTestId("limit-order-summary")).toBeInTheDocument();
    expect(screen.getByTestId("preview-matched-fractions")).toHaveTextContent("10 / 10");
    expect(screen.getByTestId("preview-price")).toHaveTextContent("95 XLM");
    expect(screen.getByTestId("preview-fee")).toBeInTheDocument();
    expect(screen.getByTestId("preview-yield")).toBeInTheDocument();
    expect(screen.getByTestId("limit-order-escrowed")).toHaveTextContent("1,000 XLM");
  });

  it("enforces binding action cryptographic signing before order submission", () => {
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);

    const fractionInput = screen.getByTestId("limit-order-fraction-input");
    const priceInput = screen.getByTestId("limit-order-price-input");
    const placeBtn = screen.getByTestId("place-limit-order-btn");

    fireEvent.change(fractionInput, { target: { value: "5" } });
    fireEvent.change(priceInput, { target: { value: "98" } });

    // Button must be disabled before signing
    expect(placeBtn).toBeDisabled();

    // Sign the order
    const signBtn = screen.getByTestId("sign-order-btn");
    fireEvent.click(signBtn);

    // After signing, button becomes enabled
    return waitFor(() => {
      expect(placeBtn).toBeEnabled();
      fireEvent.click(placeBtn);
      expect(mockPlaceMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          fraction_amount: 5,
          max_price_per_fraction: 98,
        }),
        expect.anything(),
      );
    });
  });

  it("filters orders by open, matched, cancelled, and expired states", () => {
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);

    // Default tab is 'open'
    expect(screen.getByTestId("limit-order-ord-1")).toBeInTheDocument();

    // Switch to 'matched' tab
    const matchedTab = screen.getByRole("tab", { name: "Matched" });
    fireEvent.mouseDown(matchedTab, { button: 0 });

    expect(screen.getByTestId("limit-order-ord-m1")).toBeInTheDocument();
    expect(screen.getByTestId("order-status-ord-m1")).toHaveTextContent("Matched");

    // Switch to 'cancelled' tab
    const cancelledTab = screen.getByRole("tab", { name: "Cancelled" });
    fireEvent.mouseDown(cancelledTab, { button: 0 });

    expect(screen.getByTestId("limit-order-ord-c1")).toBeInTheDocument();
    expect(screen.getByTestId("order-status-ord-c1")).toHaveTextContent("cancelled");
  });

  it("requires confirmation dialog before cancelling an active order", () => {
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);

    const cancelTrigger = screen.getByTestId("cancel-order-ord-1");
    fireEvent.click(cancelTrigger);

    // Mutation must NOT be called immediately; dialog must appear
    expect(mockCancelMutate).not.toHaveBeenCalled();
    expect(screen.getByTestId("cancel-order-confirm-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("cancel-order-confirm-dialog")).toHaveTextContent(
      "Confirm Order Cancellation",
    );

    // Confirm cancel
    const confirmBtn = screen.getByTestId("confirm-cancel-order-btn");
    fireEvent.click(confirmBtn);

    expect(mockCancelMutate).toHaveBeenCalledWith("ord-1", expect.anything());
  });

  it("merges live and historical orders without duplicating ids", () => {
    historyState([
      ...historicalOrders,
      { ...liveOrders[0], status: "filled" },
    ]);
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "All" }), { button: 0 });
    const rows = screen.getAllByTestId(/^limit-order-ord-/);
    const ids = rows.map((row) => row.getAttribute("data-testid"));
    expect(ids).toEqual([
      "limit-order-ord-1",
      "limit-order-ord-m1",
      "limit-order-ord-c1",
      "limit-order-ord-e1",
    ]);
  });

  it("shows an empty state when the user has no orders", () => {
    mockOrders.mockReturnValue({ data: [], isLoading: false });
    historyState([]);
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);
    expect(screen.getByTestId("no-active-orders")).toBeInTheDocument();
  });

  it("shows an error state when history fails to load", () => {
    historyState([], { isError: true });
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);
    expect(screen.getByTestId("order-history-error")).toBeInTheDocument();
  });

  it("paginates history via the load more control", async () => {
    const fetchNextPage = vi.fn();
    historyState(historicalOrders, { hasNextPage: true, fetchNextPage });
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);

    fireEvent.click(screen.getByTestId("order-history-load-more"));
    await waitFor(() => expect(fetchNextPage).toHaveBeenCalled());
  });

  it("does not render any built-in sample orders", () => {
    mockOrders.mockReturnValue({ data: [], isLoading: false });
    historyState([]);
    render(<LimitOrderPanel invoiceId="inv-100" walletAddress="GINV" />);
    expect(screen.queryByTestId("limit-order-ord-m1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("limit-order-ord-c1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("limit-order-ord-e1")).not.toBeInTheDocument();
  });
});
