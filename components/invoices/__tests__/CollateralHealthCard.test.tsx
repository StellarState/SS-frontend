import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CollateralHealthCard } from "../CollateralHealthCard";

const mockUseCollateralHealth = vi.fn();
vi.mock("@/hooks/useCollateralHealth", () => ({ useCollateralHealth: mockUseCollateralHealth }));
vi.mock("@/components/invoices/TopUpCollateralModal", () => ({ TopUpCollateralModal: () => null }));
vi.mock("@/components/invoices/CollateralWithdrawalModal", () => ({ CollateralWithdrawalModal: () => null }));

beforeEach(() => vi.clearAllMocks());

describe("CollateralHealthCard", () => {
  it("shows healthy buffer and threshold values and permits a safe withdrawal", () => {
    mockUseCollateralHealth.mockReturnValue({ data: { required: 100, posted: 150, ratio: 1.5, band: "safe", warning_ratio: 1.2, liquidation_ratio: 1, minimum_withdrawal_ratio: 1.1 }, isLoading: false, isError: false });
    render(<CollateralHealthCard invoiceId="inv-1" />);
    expect(screen.getByTestId("collateral-health-card")).toHaveTextContent("Buffer: 50 XLM");
    expect(screen.getByText("Warning threshold: 120%")).toBeInTheDocument();
    expect(screen.getByTestId("open-collateral-withdrawal")).not.toBeDisabled();
  });

  it("shows critical health and blocks withdrawals without a minimum threshold", () => {
    mockUseCollateralHealth.mockReturnValue({ data: { required: 100, posted: 90, ratio: 0.9, band: "critical", warning_ratio: 1.2, liquidation_ratio: 1, minimum_withdrawal_ratio: null }, isLoading: false, isError: false });
    render(<CollateralHealthCard invoiceId="inv-2" />);
    expect(screen.getByTestId("collateral-health-card")).toHaveTextContent("Critical");
    expect(screen.getByTestId("open-collateral-withdrawal")).toBeDisabled();
  });
});
