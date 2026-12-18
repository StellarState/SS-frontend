import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DiscountRatesEditor } from "../DiscountRatesEditor";

const { mockUseDiscountRates, mockUpdate, mockPreview } = vi.hoisted(() => ({
  mockUseDiscountRates: vi.fn(),
  mockUpdate: vi.fn(),
  mockPreview: vi.fn(),
}));

vi.mock("@/hooks/useAdminTools", () => ({ useDiscountRates: mockUseDiscountRates }));

const currentRates = ["A", "B", "C", "D"].map((risk_tier, index) => ({
  risk_tier,
  tenor_days: 30,
  tenor_label: "30 days",
  rate_percentage: index + 2,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockUseDiscountRates.mockReturnValue({
    data: {
      current_rates: currentRates,
      effective_from: "2026-12-18T00:00:00.000Z",
      scheduled_changes: [],
      history: [],
    },
    isLoading: false,
    error: null,
    update: { mutate: mockUpdate, isPending: false, error: null },
    preview: { mutate: mockPreview, isPending: false, data: null, error: null },
  });
});

describe("DiscountRatesEditor", () => {
  it("blocks a non-monotonic tier grid and requires an effective date and note", () => {
    render(<DiscountRatesEditor />);
    const save = screen.getByTestId("save-discount-rates");
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByTestId("discount-rate-D-30"), { target: { value: "3.5" } });
    expect(screen.getByText(/must not decrease as risk tier increases/i)).toBeInTheDocument();
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByTestId("discount-rate-D-30"), { target: { value: "4.5" } });
    fireEvent.change(screen.getByTestId("discount-change-note"), { target: { value: "Updated expected loss assumptions" } });
    expect(save).not.toBeDisabled();
    fireEvent.click(save);
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
      effective_from: "2026-12-18T00:00:00.000Z",
      note: "Updated expected loss assumptions",
    }));
  });
});
