import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AutoInvestRulesPage } from "../AutoInvestRulesPage";
import type { SavedAutoInvestRule } from "@/lib/api/autoInvest";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), loading: vi.fn() },
}));

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => ({ address: "GINV", isConnected: true }),
}));

const fetchRules = vi.fn();
const fetchHistory = vi.fn();
const createRule = vi.fn();
const updateRule = vi.fn();
const toggleRule = vi.fn();
const deleteRule = vi.fn();

vi.mock("@/lib/api/autoInvest", () => ({
  fetchAutoInvestRules: (...args: unknown[]) => fetchRules(...args),
  fetchAutoInvestExecutedEvents: (...args: unknown[]) => fetchHistory(...args),
  createAutoInvestRule: (...args: unknown[]) => createRule(...args),
  updateAutoInvestRule: (...args: unknown[]) => updateRule(...args),
  setAutoInvestRuleEnabled: (...args: unknown[]) => toggleRule(...args),
  deleteAutoInvestRule: (...args: unknown[]) => deleteRule(...args),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AutoInvestRulesPage />
    </QueryClientProvider>,
  );
}

const savedRule: SavedAutoInvestRule = {
  id: "rule-1",
  name: "High Yield Tech",
  category: "Technology",
  minYield: 8,
  maxFaceValue: 50000,
  riskTier: "Medium",
  maxPerInvoice: 10000,
  isEnabled: true,
  createdAt: "2026-10-01",
};

describe("AutoInvestRulesPage (#823)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchHistory.mockResolvedValue([]);
  });

  it("shows the empty state for a user with no saved rules", async () => {
    fetchRules.mockResolvedValue([]);
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId("rules-empty")).toBeInTheDocument(),
    );
    expect(screen.getByText("No rules created yet")).toBeInTheDocument();
  });

  it("lists only the rules returned by the API", async () => {
    fetchRules.mockResolvedValue([savedRule]);
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("High Yield Tech")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Conservative Strategy")).not.toBeInTheDocument();
    expect(screen.getByText("Total Rules").nextSibling).toHaveTextContent("1");
  });

  it("shows an error state when the rules request fails", async () => {
    fetchRules.mockRejectedValue(new Error("Failed to fetch auto-invest rules"));
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("Could not load your rules")).toBeInTheDocument(),
    );
  });

  it("lists auto-invest history from the executed events API", async () => {
    fetchRules.mockResolvedValue([]);
    fetchHistory.mockResolvedValue([
      {
        id: "evt-1",
        invoice_id: "INV-2026-001",
        invoice_title: "Acme receivable",
        amount: 5000,
        yield_percentage: 8.5,
        sector: "Technology",
        executed_at: "2026-10-15T14:30:00",
      },
    ]);
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("INV-2026-001")).toBeInTheDocument(),
    );
  });
});
