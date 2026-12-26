import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LoyaltyTierPage } from "../LoyaltyTierPage";
import type { InvestorLoyalty, LoyaltyLedgerEntryPayload } from "@/lib/api/dividends";

const mockLoyalty = vi.fn();
const mockLedger = vi.fn();

vi.mock("@/hooks/useInvestorLoyalty", () => ({
  useInvestorLoyalty: () => mockLoyalty(),
}));

vi.mock("@/hooks/useLoyaltyLedger", () => ({
  useLoyaltyLedger: () => mockLedger(),
}));

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => ({ address: "GINV", isConnected: true }),
}));

vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: () => {} }));

const tiers: InvestorLoyalty["tiers"] = [
  { tier: "bronze", threshold: 0, fee_discount: 0, yield_boost: 0 },
  { tier: "silver", threshold: 10000, fee_discount: 5, yield_boost: 0.25 },
  { tier: "gold", threshold: 50000, fee_discount: 10, yield_boost: 0.5 },
  { tier: "platinum", threshold: 200000, fee_discount: 20, yield_boost: 1 },
];

const serverEntries: LoyaltyLedgerEntryPayload[] = [
  {
    id: "rw-1",
    date: "2026-10-15T10:00:00Z",
    type: "earned",
    amount: 150,
    description: "Yield boost multiplier on Invoice #INV-882",
    category: "yield_boost",
    status: "cleared",
  },
  {
    id: "rw-2",
    date: "2026-10-28T14:30:00Z",
    type: "earned",
    amount: 50,
    description: "Silver tier fee discount rebate",
    category: "fee_discount",
    status: "cleared",
  },
  {
    id: "rw-3",
    date: "2026-11-05T09:15:00Z",
    type: "redeemed",
    amount: 100,
    description: "Redemption to Stellar USDC wallet",
    category: "cashback",
    status: "cleared",
  },
];

function loyalty(overrides: Partial<InvestorLoyalty> = {}) {
  mockLoyalty.mockReturnValue({
    data: { tier: "silver", cumulative_volume: 30000, tiers, promoted_at: null, ...overrides },
    isLoading: false,
    isError: false,
  });
}

function ledger(
  entries: LoyaltyLedgerEntryPayload[] = serverEntries,
  overrides: Partial<ReturnType<typeof makeLedgerState>> = {},
) {
  mockLedger.mockReturnValue({
    ...makeLedgerState(entries),
    ...overrides,
  });
}

function makeLedgerState(entries: LoyaltyLedgerEntryPayload[]) {
  return {
    data: {
      pages: [{ entries, has_more: false, next_cursor: null }],
    },
    isLoading: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  };
}

describe("LoyaltyTierPage (#824)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the current tier and cumulative volume", () => {
    loyalty();
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("current-tier-name")).toHaveTextContent("Silver");
    expect(screen.getByTestId("cumulative-volume")).toHaveTextContent("30,000 XLM");
  });

  it("shows progress toward the next tier threshold", () => {
    loyalty();
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("tier-progress-percent")).toHaveTextContent("50%");
    expect(screen.getByTestId("tier-remaining")).toHaveTextContent(
      "20,000 XLM more to reach Gold",
    );
  });

  it("renders a benefits row for all four tiers", () => {
    loyalty();
    ledger();
    render(<LoyaltyTierPage />);
    for (const tier of ["bronze", "silver", "gold", "platinum"]) {
      expect(screen.getByTestId(`tier-row-${tier}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("tier-row-gold")).toHaveTextContent("10%");
  });

  it("shows the upgrade banner within 48h of promotion", () => {
    loyalty({ promoted_at: new Date(Date.now() - 60 * 60 * 1000).toISOString() });
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("tier-upgrade-banner")).toBeInTheDocument();
  });

  it("hides the upgrade banner after 48h", () => {
    loyalty({ promoted_at: new Date(Date.now() - 49 * 60 * 60 * 1000).toISOString() });
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.queryByTestId("tier-upgrade-banner")).toBeNull();
  });

  it("shows Max Tier Reached at platinum", () => {
    loyalty({ tier: "platinum", cumulative_volume: 250000 });
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("max-tier-reached")).toHaveTextContent("Max Tier Reached");
    expect(screen.queryByTestId("tier-progress-bar")).toBeNull();
  });

  it("shows dated threshold and verified server snapshot evaluation badge", () => {
    loyalty();
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("dated-threshold")).toBeInTheDocument();
    expect(screen.getByTestId("server-snapshot-badge")).toHaveTextContent(/Server Snapshot:/i);
  });

  it("reconciles the ledger from server entries and allows redemption", () => {
    loyalty();
    ledger();
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("rewards-ledger-card")).toBeInTheDocument();
    expect(screen.getByTestId("ledger-balance")).toHaveTextContent("100 XLM"); // 150 + 50 - 100

    const input = screen.getByTestId("redeem-amount-input");
    const submitBtn = screen.getByTestId("redeem-submit-btn");

    fireEvent.change(input, { target: { value: "50" } });
    fireEvent.click(submitBtn);

    expect(screen.getByTestId("redemption-success")).toHaveTextContent("Successfully redeemed 50 XLM");
    expect(screen.getByTestId("ledger-balance")).toHaveTextContent("50 XLM");
  });

  it("shows a zero-reward empty state for new users", () => {
    loyalty();
    ledger([]);
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("ledger-empty")).toBeInTheDocument();
    expect(screen.getByTestId("ledger-balance")).toHaveTextContent("0 XLM");
  });

  it("shows an error state when the ledger request fails", () => {
    loyalty();
    ledger([], { isError: true });
    render(<LoyaltyTierPage />);
    expect(screen.getByTestId("ledger-error")).toBeInTheDocument();
  });

  it("paginates history via the load more control", async () => {
    loyalty();
    const fetchNextPage = vi.fn();
    ledger(serverEntries, {
      hasNextPage: true,
      fetchNextPage,
    });
    render(<LoyaltyTierPage />);

    fireEvent.click(screen.getByTestId("ledger-load-more"));
    await waitFor(() => expect(fetchNextPage).toHaveBeenCalled());
  });
});
