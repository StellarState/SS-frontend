import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PartialSettlementAllocationEditor } from "../PartialSettlementAllocationEditor";

const { mockUsePartialSettlements, mockPreview, mockPropose, mockApprove, mockPreviewData, mockAuthAddress } = vi.hoisted(() => ({
  mockUsePartialSettlements: vi.fn(),
  mockPreview: vi.fn(),
  mockPropose: vi.fn(),
  mockApprove: vi.fn(),
  mockPreviewData: { current: null as null | { amount_received: number; principal: number; fees: number; reserve: number; distributions: Array<{ investor_address: string; principal: number; fees: number; reserve: number; total: number }> } },
  mockAuthAddress: { current: "GAPPROVER" },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ address: mockAuthAddress.current, jwt: "issuer-jwt" }) }));
vi.mock("@/hooks/useProtectionFlows", () => ({
  usePartialSettlements: mockUsePartialSettlements,
  usePartialSettlementPreview: () => ({ mutateAsync: mockPreview, isPending: false, data: mockPreviewData.current, error: null }),
  useProposePartialSettlement: () => ({ mutateAsync: mockPropose, isPending: false, error: null }),
  useApprovePartialSettlement: () => ({ mutate: mockApprove, isPending: false }),
}));

const invoice = {
  invoice_id: "inv-partial-1",
  title: "Northwind receivable",
  payment_received: 150,
  currency: "XLM",
  principal_due: 120,
  fees_due: 50,
  reserve_target: 20,
  positions: [{ investor_address: "GINVESTOR", principal_owed: 120 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPreviewData.current = null;
  mockAuthAddress.current = "GAPPROVER";
  mockPreview.mockResolvedValue({ amount_received: 150, principal: 120, fees: 30, reserve: 0, distributions: [{ investor_address: "GINVESTOR", principal: 120, fees: 30, reserve: 0, total: 150 }] });
  mockPropose.mockResolvedValue({ id: "proposal-1" });
  mockUsePartialSettlements.mockReturnValue({ data: { invoices: [invoice], proposals: [{ id: "proposal-pending", invoice_id: "inv-partial-1", invoice_title: "Northwind receivable", amount_received: 90, principal: 80, fees: 10, reserve: 0, status: "pending_approval", proposed_by: "GISSUER", created_at: "2026-12-18T00:00:00.000Z", preview: { amount_received: 90, principal: 80, fees: 10, reserve: 0, distributions: [] } }] }, isLoading: false, error: null });
});

describe("PartialSettlementAllocationEditor", () => {
  it("requires exact totals, previews distributions, and submits for approval", async () => {
    const view = render(<PartialSettlementAllocationEditor />);
    expect(screen.getByTestId("allocation-total")).toHaveTextContent("Allocated 150 XLM of 150 XLM");
    const propose = screen.getByTestId("propose-partial-allocation");
    expect(propose).toBeDisabled();

    fireEvent.click(screen.getByTestId("preview-partial-allocation"));
    await vi.waitFor(() => expect(mockPreview).toHaveBeenCalledWith({ invoice_id: "inv-partial-1", amount_received: 150, principal: 120, fees: 30, reserve: 0 }));
    mockPreviewData.current = { amount_received: 150, principal: 120, fees: 30, reserve: 0, distributions: [{ investor_address: "GINVESTOR", principal: 120, fees: 30, reserve: 0, total: 150 }] };
    view.rerender(<PartialSettlementAllocationEditor />);
    fireEvent.click(screen.getByTestId("propose-partial-allocation"));
    await vi.waitFor(() => expect(mockPropose).toHaveBeenCalledWith({ invoice_id: "inv-partial-1", amount_received: 150, principal: 120, fees: 30, reserve: 0 }));
  });

  it("requires a different authorized issuer for proposal approval", () => {
    render(<PartialSettlementAllocationEditor />);
    const approve = screen.getByTestId("approve-partial-proposal-pending");
    expect(approve).not.toBeDisabled();
    fireEvent.click(approve);
    expect(mockApprove).toHaveBeenCalledWith("proposal-pending");
  });

  it("blocks the issuer who proposed the allocation from approving it", () => {
    mockAuthAddress.current = "GISSUER";
    render(<PartialSettlementAllocationEditor />);
    expect(screen.getByTestId("approve-partial-proposal-pending")).toBeDisabled();
  });
});
