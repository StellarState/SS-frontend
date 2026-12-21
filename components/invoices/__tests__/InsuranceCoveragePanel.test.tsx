import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { InsuranceCoveragePanel } from "../InsuranceCoveragePanel";

const { mockUseInvoiceInsurance, mockSubmitClaim } = vi.hoisted(() => ({
  mockUseInvoiceInsurance: vi.fn(),
  mockSubmitClaim: vi.fn(),
}));
vi.mock("@/hooks/useProtectionFlows", () => ({
  useInvoiceInsurance: mockUseInvoiceInsurance,
  useSubmitInsuranceClaim: () => ({ mutate: mockSubmitClaim, isPending: false, error: null }),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ address: "GINVESTOR", jwt: "investor-jwt" }) }));

beforeEach(() => {
  vi.clearAllMocks();
  mockUseInvoiceInsurance.mockReturnValue({
    data: {
      invoice_id: "inv-cover-1",
      provider: "Northstar Mutual",
      policy_number: "POL-44",
      premium: 12,
      premium_currency: "XLM",
      coverage_limit: 1000,
      deductible: 100,
      status: "active",
      claims: [],
    },
    isLoading: false,
    isError: false,
    error: null,
  });
});

describe("InsuranceCoveragePanel", () => {
  it("requires incident details, signed evidence, and confirmation before submission", () => {
    render(<InsuranceCoveragePanel invoiceId="inv-cover-1" />);
    expect(screen.getByText("Northstar Mutual")).toBeInTheDocument();
    expect(screen.getByText("1,000 XLM")).toBeInTheDocument();
    const submit = screen.getByTestId("submit-insurance-claim");
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByTestId("insurance-incident-date"), { target: { value: "2026-12-17" } });
    fireEvent.change(screen.getByTestId("insurance-incident-description"), { target: { value: "Water damage to stored inventory" } });
    const file = new File(["signed report"], "incident.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("insurance-signed-evidence"), { target: { files: [file] } });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByTestId("insurance-signed-confirmation"));
    expect(submit).not.toBeDisabled();
    fireEvent.click(submit);
    expect(mockSubmitClaim).toHaveBeenCalledWith({
      incident_date: "2026-12-17",
      description: "Water damage to stored inventory",
      signed_evidence: file,
      signed_evidence_confirmed: true,
    }, expect.any(Object));
  });

  it("shows updated protection after a resolved claim", () => {
    mockUseInvoiceInsurance.mockReturnValue({
      data: {
        invoice_id: "inv-cover-1",
        provider: "Northstar Mutual",
        policy_number: "POL-44",
        premium: 12,
        premium_currency: "XLM",
        coverage_limit: 1000,
        deductible: 100,
        status: "active",
        claims: [{ id: "claim-1", incident_date: "2026-12-01", submitted_at: "2026-12-02", status: "paid", payout_amount: 500 }],
        protection_after_resolution: { coverage_limit: 800, deductible: 125, status: "active", updated_at: "2026-12-18T00:00:00.000Z" },
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    render(<InsuranceCoveragePanel invoiceId="inv-cover-1" />);
    expect(screen.getByTestId("insurance-protection-update")).toHaveTextContent("800 XLM limit");
    expect(screen.getByTestId("insurance-claim-history")).toHaveTextContent("paid");
  });
});
