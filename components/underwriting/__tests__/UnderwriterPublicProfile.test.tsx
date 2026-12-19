import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { UnderwriterPublicProfile } from "../UnderwriterPublicProfile";

const { mockProfile, mockFollow } = vi.hoisted(() => ({ mockProfile: vi.fn(), mockFollow: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ address: "GVIEWER", jwt: "viewer-jwt" }) }));
vi.mock("@/hooks/useReviewWorkflows", () => ({ useUnderwriterProfile: mockProfile, useFollowUnderwriter: () => ({ mutate: mockFollow, isPending: false }) }));

const profile = {
  address: "GUNDERWRITER",
  display_name: "Northstar Cover",
  total_capacity: 1000,
  active_cover: 350,
  settled_invoices: 8,
  defaulted_invoices: 2,
  active_cover_count: 3,
  losses_absorbed: 40,
  stakes: [{ invoice_id: "inv-1", invoice_title: "Alpha", amount: 350, status: "active" as const, created_at: "2026-12-01T00:00:00.000Z" }],
  slashing_history: [{ id: "slash-1", invoice_id: "inv-0", amount: 40, reason: "Default cover loss", created_at: "2026-11-01T00:00:00.000Z" }],
  followed: false,
  alerts_enabled: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockProfile.mockReturnValue({ data: profile, isLoading: false, error: null });
});

describe("UnderwriterPublicProfile", () => {
  it("shows reputation, available capacity, losses and stake history", () => {
    render(<UnderwriterPublicProfile address="GUNDERWRITER" />);
    expect(screen.getByTestId("underwriter-public-profile")).toHaveTextContent("80 reputation");
    expect(screen.getByText("650 XLM")).toBeInTheDocument();
    expect(screen.getByText("40 XLM")).toBeInTheDocument();
    expect(screen.getByText("Default cover loss")).toBeInTheDocument();
  });

  it("persists follow and status alert preferences", () => {
    render(<UnderwriterPublicProfile address="GUNDERWRITER" />);
    fireEvent.click(screen.getByTestId("underwriter-follow"));
    expect(mockFollow).toHaveBeenCalledWith({ followed: true, alerts_enabled: true });
  });
});
