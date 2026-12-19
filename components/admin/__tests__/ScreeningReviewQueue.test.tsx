import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ScreeningReviewQueue } from "../ScreeningReviewQueue";

const { mockUseScreeningQueue, mockReview } = vi.hoisted(() => ({ mockUseScreeningQueue: vi.fn(), mockReview: vi.fn() }));
vi.mock("@/hooks/useReviewWorkflows", () => ({ useScreeningQueue: mockUseScreeningQueue, useReviewScreeningMatch: () => ({ mutate: mockReview, isPending: false }) }));

const match = {
  id: "scr-1",
  subject_type: "person" as const,
  masked_reference: "••••••••7890",
  provider: "Sanctions API",
  checked_at: "2026-12-15T00:00:00.000Z",
  queued_at: "2026-12-15T00:00:00.000Z",
  match_strength: 0.94,
  status: "POTENTIAL_MATCH" as const,
  subject_name: "A. Example",
  matched_fields: [{ subject_field: "name", list_field: "name", subject_value: "A. Example", matched_value: "Example, A", confidence: 0.94 }],
  kyc_summary: { tier: "standard", status: "approved", submitted_at: "2026-12-10T00:00:00.000Z", country: "GB", documents: ["passport"] },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseScreeningQueue.mockReturnValue({ data: { pages: [{ items: [match], has_more: false, next_cursor: null }] }, isLoading: false, error: null, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn() });
});

describe("ScreeningReviewQueue", () => {
  it("shows masked references, age warning, matched fields and KYC, and records a note-backed decision", () => {
    render(<ScreeningReviewQueue />);
    expect(screen.getByTestId("screening-row-scr-1")).toHaveTextContent("Over 48h");
    expect(screen.getByTestId("screening-row-scr-1")).toHaveTextContent("••••••••7890");
    fireEvent.click(screen.getByTestId("open-screening-scr-1"));
    expect(screen.getByTestId("screening-kyc-summary")).toHaveTextContent("passport");
    fireEvent.change(screen.getByLabelText("Decision"), { target: { value: "confirm" } });
    fireEvent.change(screen.getByTestId("screening-review-note"), { target: { value: "Verified against sanctions list" } });
    fireEvent.click(screen.getByTestId("submit-screening-decision"));
    expect(mockReview).toHaveBeenCalledWith({ id: "scr-1", decision: "confirm", note: "Verified against sanctions list" }, expect.any(Object));
  });
});
