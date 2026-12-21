import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RiskWeightsEditor } from "../RiskWeightsEditor";

const { mockUseRiskWeights, mockPreview, mockPublish, mockRestore } = vi.hoisted(() => ({
  mockUseRiskWeights: vi.fn(),
  mockPreview: vi.fn(),
  mockPublish: vi.fn(),
  mockRestore: vi.fn(),
}));

vi.mock("@/hooks/useAdminTools", () => ({ useRiskWeights: mockUseRiskWeights }));

const factors = [
  { key: "payment_history", label: "Payment history", description: "Repayment performance", weight: 50 },
  { key: "issuer_age", label: "Issuer age", description: "Account history", weight: 50 },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockUseRiskWeights.mockReturnValue({
    data: { version: 3, required_total: 100, factors, history: [] },
    isLoading: false,
    error: null,
    preview: { mutate: mockPreview, isPending: false, data: null, error: null },
    publish: { mutate: mockPublish, isPending: false, error: null },
    restore: { mutate: mockRestore, isPending: false, error: null },
  });
});

describe("RiskWeightsEditor", () => {
  it("requires a valid total and change note before publishing", () => {
    render(<RiskWeightsEditor />);
    const publish = screen.getByTestId("publish-risk-weights");
    expect(publish).toBeDisabled();

    fireEvent.change(screen.getByTestId("risk-weight-input-payment_history"), { target: { value: "45" } });
    expect(publish).toBeDisabled();
    fireEvent.change(screen.getByTestId("risk-weight-input-issuer_age"), { target: { value: "55" } });
    expect(publish).toBeDisabled();

    fireEvent.change(screen.getByTestId("risk-weight-note"), { target: { value: "Recalibrated from observed defaults" } });
    expect(publish).not.toBeDisabled();
    fireEvent.click(publish);
    expect(mockPublish).toHaveBeenCalledWith({
      weights: [
        { key: "payment_history", weight: 45 },
        { key: "issuer_age", weight: 55 },
      ],
      note: "Recalibrated from observed defaults",
    });
  });
});
