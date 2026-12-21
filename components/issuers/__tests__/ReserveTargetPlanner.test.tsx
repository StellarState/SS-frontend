import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { ReserveTargetPlanner } from "../ReserveTargetPlanner";
import type { ScheduledContribution, SettlementObligation } from "@/lib/reservePlanner";

const saveMutate = vi.fn();
const removeMutate = vi.fn();

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => ({ address: "GISSUER", isConnected: true }),
}));

vi.mock("@/hooks/useReservePlanner", () => ({
  useReservePlanner: () => ({
    obligations: [],
    contributions: [],
    isLoading: false,
    isError: false,
    save: { mutate: saveMutate, isPending: false },
    remove: { mutate: removeMutate, isPending: false },
  }),
}));

function daysFromNow(days: number) {
  return new Date(Date.now() + 86_400_000 * days).toISOString().slice(0, 10);
}

const sampleObligations: SettlementObligation[] = [
  {
    id: "obl-1",
    invoiceId: "INV-8021",
    invoiceTitle: "Logistics Vehicle Fleet Settlement",
    dueDate: daysFromNow(5),
    amount: 15000,
    currency: "USDC",
    status: "pending",
  },
  {
    id: "obl-2",
    invoiceId: "INV-8035",
    invoiceTitle: "Solar Array Inverter Shipments",
    dueDate: daysFromNow(12),
    amount: 22000,
    currency: "USDC",
    status: "pending",
  },
  {
    id: "obl-3",
    invoiceId: "INV-8049",
    invoiceTitle: "Semiconductor Sensor Components",
    dueDate: daysFromNow(24),
    amount: 35000,
    currency: "USDC",
    status: "pending",
  },
  {
    id: "obl-4",
    invoiceId: "INV-8060",
    invoiceTitle: "Raw Copper Cathode Purchase",
    dueDate: daysFromNow(45),
    amount: 40000,
    currency: "USDC",
    status: "pending",
  },
];

const sampleContributions: ScheduledContribution[] = [
  {
    id: "contrib-init-1",
    date: daysFromNow(3),
    amount: 10000,
    sourceAccount: "Issuer Treasury Multi-Sig",
    description: "Operating account settlement top-up",
    recurring: "none",
  },
];

describe("ReserveTargetPlanner (#826)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders KPIs, obligations, and threshold alerts for shortfall", () => {
    render(
      <ReserveTargetPlanner
        initialBalance={5000}
        initialObligations={sampleObligations}
        initialContributions={sampleContributions}
        currency="USDC"
      />
    );

    expect(screen.getByTestId("reserve-target-planner")).toBeInTheDocument();
    expect(screen.getByText("Issuer Liquidity Reserve Target Planner")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-current-balance")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-upcoming-obligations")).toBeInTheDocument();

    // Check threshold warnings container
    expect(screen.getByTestId("threshold-warnings-container")).toBeInTheDocument();
    expect(screen.getByTestId("obligation-row-obl-1")).toBeInTheDocument();
    expect(screen.getByTestId("obligation-row-obl-4")).toBeInTheDocument();
  });

  it("shows empty states when there is no server data and no sample defaults", () => {
    render(<ReserveTargetPlanner initialBalance={0} currency="USDC" />);

    expect(screen.getByTestId("obligations-empty")).toBeInTheDocument();
    expect(screen.getByTestId("contributions-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("threshold-warnings-container")).not.toBeInTheDocument();
  });

  it("allows adding and removing a what-if contribution with a clear label", () => {
    render(
      <ReserveTargetPlanner
        initialBalance={10000}
        initialObligations={[]}
        initialContributions={[]}
        currency="USDC"
      />
    );

    fireEvent.click(screen.getByTestId("input-contrib-what-if"));
    const amountInput = screen.getByTestId("input-contrib-amount");
    const descInput = screen.getByTestId("input-contrib-desc");
    const addBtn = screen.getByTestId("add-contribution-btn");

    fireEvent.change(amountInput, { target: { value: "30000" } });
    fireEvent.change(descInput, { target: { value: "Q4 settlement fund" } });
    fireEvent.click(addBtn);

    expect(screen.getByText(/Q4 settlement fund/)).toBeInTheDocument();
    expect(screen.getByText("What-if")).toBeInTheDocument();
    expect(saveMutate).not.toHaveBeenCalled();

    // Remove the contribution
    const removeBtn = screen.getByRole("button", { name: /Remove contribution/i });
    fireEvent.click(removeBtn);

    expect(screen.queryByText(/Q4 settlement fund/)).not.toBeInTheDocument();
  });

  it("persists a scheduled contribution through the API", async () => {
    render(
      <ReserveTargetPlanner
        initialBalance={10000}
        initialObligations={[]}
        initialContributions={[]}
        currency="USDC"
      />
    );

    fireEvent.change(screen.getByTestId("input-contrib-amount"), {
      target: { value: "12000" },
    });
    fireEvent.change(screen.getByTestId("input-contrib-desc"), {
      target: { value: "Reserve top-up" },
    });
    fireEvent.click(screen.getByTestId("add-contribution-btn"));

    await waitFor(() =>
      expect(saveMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 12000,
          description: "Reserve top-up",
        }),
        expect.anything(),
      ),
    );
  });

  it("stops shortfall warnings and displays funded banner when target is met", () => {
    // 200,000 USDC easily covers the sample obligations (~112,000 USDC)
    render(
      <ReserveTargetPlanner
        initialBalance={200000}
        initialObligations={sampleObligations}
        initialContributions={sampleContributions}
        currency="USDC"
      />
    );

    expect(screen.getByTestId("target-funded-banner")).toBeInTheDocument();
    expect(screen.getByText("Reserve Target Met")).toBeInTheDocument();
    expect(screen.queryByTestId("threshold-warnings-container")).not.toBeInTheDocument();
  });

  it("triggers CSV export without crashing", () => {
    const createObjectURLMock = vi.fn(() => "blob:mock-url");
    const revokeObjectURLMock = vi.fn();
    window.URL.createObjectURL = createObjectURLMock;
    window.URL.revokeObjectURL = revokeObjectURLMock;

    render(<ReserveTargetPlanner initialBalance={10000} />);

    const exportBtn = screen.getByTestId("export-reserve-plan-csv");
    fireEvent.click(exportBtn);

    expect(createObjectURLMock).toHaveBeenCalled();
  });
});
