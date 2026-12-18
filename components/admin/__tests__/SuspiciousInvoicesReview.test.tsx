import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SuspiciousInvoicesReview } from "../SuspiciousInvoicesReview";

const { mockUseSuspiciousInvoices, mockReview } = vi.hoisted(() => ({
  mockUseSuspiciousInvoices: vi.fn(),
  mockReview: vi.fn(),
}));

vi.mock("@/hooks/useAdminTools", () => ({
  useSuspiciousInvoices: mockUseSuspiciousInvoices,
  useReviewSuspiciousInvoice: () => ({ mutate: mockReview, isPending: false, error: null }),
}));

const flaggedInvoice = {
  id: "inv-sus-1",
  title: "Duplicate receivable",
  issuer_address: "GISSUER",
  invoice_number: "INV-77",
  debtor_name: "Northwind",
  amount: 24000,
  currency: "USD",
  status: "pending" as const,
  submitted_at: "2026-12-17T00:00:00.000Z",
  held_at: null,
  signals: [{ type: "document_hash" as const, description: "Document hash matches prior invoice", matched_invoice_id: "inv-old-1", matched_invoice_title: "Original receivable", confidence: 0.96 }],
  comparison: { invoice_id: "inv-old-1", title: "Original receivable", invoice_number: "INV-76", debtor_name: "Northwind", amount: 22000, currency: "USD", issuer_address: "GISSUER", submitted_at: "2026-11-17T00:00:00.000Z", document_hash: "hash-123" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSuspiciousInvoices.mockReturnValue({
    data: { pages: [{ items: [flaggedInvoice], has_more: false, next_cursor: null, pending_review_count: 7 }] },
    isLoading: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  });
});

describe("SuspiciousInvoicesReview", () => {
  it("shows server pending count, signals, and a side-by-side invoice comparison", () => {
    render(<SuspiciousInvoicesReview />);
    expect(screen.getByTestId("pending-review-count")).toHaveTextContent("7");
    expect(screen.getByText("Same document hash")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("compare-invoice-inv-sus-1"));
    expect(screen.getByTestId("flagged-invoice-details")).toHaveTextContent("Duplicate receivable");
    expect(screen.getByTestId("matching-invoice-details")).toHaveTextContent("Original receivable");
  });

  it("requires a review note before issuing a hold action", () => {
    render(<SuspiciousInvoicesReview />);
    fireEvent.click(screen.getByRole("button", { name: "Hold" }));
    const confirm = screen.getByTestId("submit-suspicious-action");
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId("suspicious-action-note"), { target: { value: "Verified duplicate document" } });
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    expect(mockReview).toHaveBeenCalledWith({ id: "inv-sus-1", action: "hold", note: "Verified duplicate document" }, expect.any(Object));
  });
});
