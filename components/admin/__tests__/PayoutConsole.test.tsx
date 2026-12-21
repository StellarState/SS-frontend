import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PayoutConsole } from "../PayoutConsole";

const { mockUsePayoutAttempts, mockUseUnmatchedPayments, mockPreviewRetry, mockRetry, mockMatch } = vi.hoisted(() => ({
  mockUsePayoutAttempts: vi.fn(),
  mockUseUnmatchedPayments: vi.fn(),
  mockPreviewRetry: vi.fn(),
  mockRetry: vi.fn(),
  mockMatch: vi.fn(),
}));

vi.mock("@/hooks/useAdminTools", () => ({
  usePayoutAttempts: mockUsePayoutAttempts,
  usePayoutRetryPreview: () => ({ mutate: mockPreviewRetry, isPending: false, data: null, error: null }),
  useRetryPayoutAttempt: () => ({ mutate: mockRetry, isPending: false }),
  useUnmatchedPayments: mockUseUnmatchedPayments,
}));

const attempt = {
  id: "pay-1",
  invoice_id: "inv-1",
  invoice_title: "Acme invoice",
  investor_address: "GINVESTOR",
  amount: 120,
  currency: "XLM",
  status: "failed" as const,
  attempt_count: 2,
  max_attempts: 3,
  last_error: "Destination account is not activated",
  tx_hash: "tx-hash-1",
  created_at: "2026-12-17T00:00:00.000Z",
  updated_at: "2026-12-18T00:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUsePayoutAttempts.mockImplementation(({ status }: { status: string }) => ({
    data: { pages: [{ items: status === "failed" ? [attempt] : [], has_more: false, next_cursor: null, summary: { failed_total: 1, pending_total: 2, unmatched_total: 3, oldest_created_at: "2026-12-10T00:00:00.000Z" } }] },
    isLoading: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }));
  mockUseUnmatchedPayments.mockReturnValue({
    data: { pages: [{ items: [{ id: "incoming-1", amount: 44, currency: "XLM", source: "Stellar", reference: "ref-1", tx_hash: "incoming-hash", received_at: "2026-12-18T00:00:00.000Z" }], has_more: false, next_cursor: null }] },
    isLoading: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    match: { mutate: mockMatch, isPending: false },
  });
});

describe("PayoutConsole", () => {
  it("shows payout summary and failure details with an explicit retry fee preview step", () => {
    render(<PayoutConsole />);
    expect(screen.getByTestId("payout-summary-strip")).toHaveTextContent("1");
    expect(screen.getByTestId("payout-attempt-pay-1")).toHaveTextContent("Destination account is not activated");
    expect(screen.getByText("2 / 3")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("preview-retry-pay-1"));
    expect(mockPreviewRetry).toHaveBeenCalledWith("pay-1");
  });

  it("matches an unmatched payment to a supplied invoice ID", () => {
    render(<PayoutConsole />);
    fireEvent.click(screen.getByTestId("payout-tab-unmatched"));
    fireEvent.change(screen.getByTestId("match-invoice-input-incoming-1"), { target: { value: "inv-88" } });
    fireEvent.click(screen.getByTestId("match-payment-incoming-1"));
    expect(mockMatch).toHaveBeenCalledWith({ paymentId: "incoming-1", invoiceId: "inv-88" });
  });
});
