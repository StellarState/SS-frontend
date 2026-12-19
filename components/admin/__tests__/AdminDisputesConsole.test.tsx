import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AdminDisputesConsole } from "../AdminDisputesConsole";

const { mockUseAdminDisputes, mockAction } = vi.hoisted(() => ({ mockUseAdminDisputes: vi.fn(), mockAction: vi.fn() }));
vi.mock("@/hooks/useReviewWorkflows", () => ({ useAdminDisputes: mockUseAdminDisputes, useAdminDisputeAction: () => ({ mutate: mockAction, isPending: false, error: null }) }));

const dispute = {
  id: "dsp-1",
  invoice_id: "inv-1",
  invoice_title: "Acme invoice",
  status: "open" as const,
  opened_at: "2026-12-15T00:00:00.000Z",
  sla_hours: 48,
  assigned_to: null,
  claimant: { address: "GCLAIMANT", role: "investor" },
  respondent: { address: "GISSUER", role: "issuer" },
  invoice_summary: { amount: 1000, currency: "XLM", due_date: "2027-01-01T00:00:00.000Z", status: "funded" },
  evidence: [{ id: "ev-1", title: "Payment receipt", type: "document", url: "/evidence/1", submitted_by: "GCLAIMANT", submitted_at: "2026-12-16T00:00:00.000Z", note: "Bank transfer" }],
  timeline: [{ id: "event-1", event: "Dispute opened", actor: "GCLAIMANT", created_at: "2026-12-15T00:00:00.000Z", rationale: "Payment not received" }],
  resolution_preview: { on_chain_action: "refund investor", amount: 950, currency: "XLM" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAdminDisputes.mockReturnValue({ data: { pages: [{ items: [dispute], has_more: false, next_cursor: null }] }, isLoading: false, error: null, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn() });
});

describe("AdminDisputesConsole", () => {
  it("shows invoice/evidence and the on-chain resolution preview", () => {
    render(<AdminDisputesConsole />);
    fireEvent.click(screen.getByTestId("open-dispute-dsp-1"));
    expect(screen.getByTestId("dispute-case-dsp-1")).toHaveTextContent("GCLAIMANT");
    expect(screen.getByTestId("dispute-case-dsp-1")).toHaveTextContent("Payment receipt");
    expect(screen.getByTestId("dispute-resolution-preview-dsp-1")).toHaveTextContent("refund investor");
  });

  it("requires a rationale before resolving and sends it with the decision", () => {
    render(<AdminDisputesConsole />);
    fireEvent.click(screen.getByTestId("open-dispute-dsp-1"));
    fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
    const confirm = screen.getByTestId("confirm-dispute-action");
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId("dispute-rationale"), { target: { value: "Evidence supports refund" } });
    fireEvent.click(confirm);
    expect(mockAction).toHaveBeenCalledWith({ id: "dsp-1", action: "resolve", rationale: "Evidence supports refund" }, expect.any(Object));
  });
});
