import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AcceptedAgreementsSection } from "@/components/settings/AcceptedAgreementsSection";
import { CURRENT_TERMS_VERSION } from "@/hooks/useAgreement";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => payload } as Response;
}

describe("AcceptedAgreementsSection Component (Issue #820)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it("displays empty state when no agreements have been accepted", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));

    render(<AcceptedAgreementsSection />);

    await waitFor(() =>
      expect(screen.getByTestId("no-agreements-message")).toBeInTheDocument()
    );
    expect(screen.getByTestId("accepted-agreements-section")).toBeInTheDocument();
    expect(screen.getByText(/No investment agreements accepted yet/i)).toBeInTheDocument();
    expect(screen.getByTestId("review-current-terms-btn")).toBeInTheDocument();
  });

  it("displays list of accepted versions loaded from the server", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        {
          version: CURRENT_TERMS_VERSION,
          acceptedAt: "2026-11-15T10:30:00.000Z",
          termsTitle: "StellarState Master Agreement",
          confirmationId: "AGR-CURRENT-123",
        },
        {
          version: "2.0.0",
          acceptedAt: "2026-06-01T12:00:00.000Z",
          termsTitle: "StellarState Master Agreement",
          confirmationId: "AGR-OLD-456",
        },
      ])
    );

    render(<AcceptedAgreementsSection />);

    await waitFor(() =>
      expect(screen.getByTestId("agreements-list")).toBeInTheDocument()
    );

    expect(screen.queryByTestId("no-agreements-message")).not.toBeInTheDocument();
    expect(screen.getByTestId(`agreement-row-${CURRENT_TERMS_VERSION}`)).toBeInTheDocument();
    expect(screen.getByTestId("agreement-row-2.0.0")).toBeInTheDocument();
    expect(screen.getByTestId(`download-agreement-${CURRENT_TERMS_VERSION}`)).toBeInTheDocument();
    expect(screen.getByText(/AGR-CURRENT-123/)).toBeInTheDocument();
    expect(screen.getByText(/AGR-OLD-456/)).toBeInTheDocument();
  });
});
