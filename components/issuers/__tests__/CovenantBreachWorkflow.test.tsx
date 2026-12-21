import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CovenantBreachWorkflow } from "../CovenantBreachWorkflow";

const { mockBreaches, mockCreate, mockVote } = vi.hoisted(() => ({
  mockBreaches: vi.fn(),
  mockCreate: vi.fn(),
  mockVote: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ address: "GISSUER", jwt: "issuer-jwt" }) }));
vi.mock("@/hooks/useProtectionFlows", () => ({
  useCovenantBreaches: mockBreaches,
  useCreateCovenantProposal: () => ({ mutateAsync: mockCreate, isPending: false, error: null }),
  useVoteOnCovenantProposal: () => ({ mutate: mockVote, isPending: false }),
}));

const breach = {
  id: "breach-1",
  covenant_name: "Debt service coverage ratio",
  measured_value: 0.9,
  threshold: 1.2,
  unit: "x",
  breached_at: "2026-12-17T00:00:00.000Z",
  evidence: [{ id: "ev-1", name: "Quarterly statement", url: "/evidence/1", submitted_at: "2026-12-17T00:00:00.000Z" }],
  proposals: [{ id: "proposal-1", action: "extension" as const, proposed_terms: "Extend cure deadline by 30 days", status: "open" as const, proposer: "GISSUER", created_at: "2026-12-18T00:00:00.000Z", expires_at: "2026-12-20T00:00:00.000Z", eligible_principal: 1000, approval_principal: 450, rejection_principal: 100, quorum_percentage: 50 }],
  timeline: [{ id: "event-1", event: "Breach confirmed", actor: "GISSUER", created_at: "2026-12-17T00:00:00.000Z", details: "DSCR below threshold" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockBreaches.mockReturnValue({ data: [breach], isLoading: false, error: null });
  mockCreate.mockResolvedValue({ id: "proposal-new" });
});

describe("CovenantBreachWorkflow", () => {
  it("shows principal-weighted quorum and records investor votes", () => {
    render(<CovenantBreachWorkflow />);
    expect(screen.getByTestId("covenant-proposal-proposal-1")).toHaveTextContent("55.0% · quorum 50%");
    expect(screen.getByTestId("covenant-proposal-proposal-1")).toHaveTextContent("Quorum reached");
    fireEvent.click(screen.getByTestId("vote-approve-proposal-1"));
    expect(mockVote).toHaveBeenCalledWith({ proposalId: "proposal-1", vote: "approve" });
  });

  it("requires proposal terms and breach evidence", () => {
    render(<CovenantBreachWorkflow />);
    const submit = screen.getByTestId("submit-cure-breach-1");
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByTestId("cure-terms-breach-1"), { target: { value: "Waive this test and reset in 30 days" } });
    expect(submit).toBeDisabled();
    const file = new File(["signed evidence"], "cure.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("cure-evidence-breach-1"), { target: { files: [file] } });
    expect(submit).not.toBeDisabled();
    fireEvent.click(submit);
    expect(mockCreate).toHaveBeenCalledWith({ action: "waiver", proposed_terms: "Waive this test and reset in 30 days", evidence: file });
  });

  it("disables voting after proposal expiry", () => {
    mockBreaches.mockReturnValue({ data: [{ ...breach, proposals: [{ ...breach.proposals[0], expires_at: "2026-12-17T00:00:00.000Z" }] }], isLoading: false, error: null });
    render(<CovenantBreachWorkflow />);
    expect(screen.getByTestId("vote-approve-proposal-1")).toBeDisabled();
  });
});
