import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  KycStatusBadge,
  shortenWallet,
  KYC_STATUS_LABELS,
} from "@/components/admin/AdminUserBadges";
import { InvoiceRow, SortHeader } from "@/components/marketplace/MarketplaceInvoiceRow";
import { ReferralMetricsCards } from "@/components/referrals/ReferralMetricsCards";
import { ReferralAccountsTable } from "@/components/referrals/ReferralAccountsTable";

describe("AdminUserBadges (Issue #809)", () => {
  it("shortens long wallet addresses", () => {
    expect(shortenWallet("GCKX6ZIFGPDAUBC7S67YP2AQQVXN2EPHSZ7JAAPIKVWZHWLP6Y2XULT2")).toBe(
      "GCKX...LT2"
    );
    expect(shortenWallet("short")).toBe("short");
  });

  it("renders a KYC status badge with the mapped label", () => {
    render(<KycStatusBadge status="approved" />);
    expect(screen.getByTestId("user-kyc-status-approved")).toHaveTextContent(
      KYC_STATUS_LABELS.approved
    );
  });
});

describe("MarketplaceInvoiceRow (Issue #809)", () => {
  const invoice = {
    id: "inv-1",
    title: "Test Invoice",
    seller: "GSELLER",
    amount: 1000,
    raised: 250,
    investor_count: 3,
    status: "open" as const,
    due_date: "2027-01-01T00:00:00Z",
    yield_percentage: 8,
    has_more: false,
    next_cursor: null,
  };

  it("renders invoice title and amount in a row card", () => {
    render(<InvoiceRow invoice={invoice as never} />);
    expect(screen.getByTestId("invoice-row-inv-1")).toBeInTheDocument();
    expect(screen.getByText("Test Invoice")).toBeInTheDocument();
    expect(screen.getByText("Amount")).toBeInTheDocument();
  });

  it("SortHeader reports the clicked field", () => {
    const onSort = vi.fn();
    render(
      <SortHeader
        label="Face Value"
        field="amount"
        activeField={null}
        activeDirection="asc"
        onSort={onSort}
      />
    );
    fireEvent.click(screen.getByTestId("sort-amount"));
    expect(onSort).toHaveBeenCalledWith("amount");
  });
});

describe("Referral extracted cards (Issue #809)", () => {
  const metrics = {
    totalCount: 5,
    qualifiedCount: 2,
    fundedCount: 1,
    retainedCount: 1,
    pendingRewardsTotal: 10,
    paidRewardsTotal: 25,
    reversedRewardsTotal: 0,
    netRewardsDisbursed: 25,
  };

  it("ReferralMetricsCards renders the stage and reward figures", () => {
    render(<ReferralMetricsCards metrics={metrics} />);
    expect(screen.getByTestId("qualified-count")).toHaveTextContent("2");
    expect(screen.getByTestId("funded-count")).toHaveTextContent("1");
    expect(screen.getByTestId("retained-count")).toHaveTextContent("1");
    expect(screen.getByTestId("paid-rewards-total")).toHaveTextContent("25");
    expect(screen.getByTestId("pending-rewards-total")).toHaveTextContent("10");
    expect(screen.getByTestId("reversed-rewards-total")).toHaveTextContent("0");
  });

  it("ReferralAccountsTable shows an empty state when no rows match", () => {
    render(
      <ReferralAccountsTable
        referrals={[]}
        filteredReferrals={[]}
        filterTab="all"
        onFilterTabChange={() => {}}
        onReverseReward={() => {}}
        isLoading={false}
      />
    );
    expect(screen.getByTestId("referral-empty-state")).toHaveTextContent(
      /No attributed referrals yet/i
    );
  });

  it("ReferralAccountsTable fires onReverseReward for a pending row", () => {
    const onReverse = vi.fn();
    render(
      <ReferralAccountsTable
        referrals={[
          {
            id: "ref-1",
            referralCode: "STELLAR-1",
            referrerWallet: "GME",
            refereeWallet: "GTHEM",
            refereeName: "Them",
            stage: "qualified",
            rewardState: "pending",
            investedAmount: 0,
            reward: 0,
            attributedAt: "2026-12-01T00:00:00Z",
          },
        ]}
        filteredReferrals={[
          {
            id: "ref-1",
            referralCode: "STELLAR-1",
            referrerWallet: "GME",
            refereeWallet: "GTHEM",
            refereeName: "Them",
            stage: "qualified",
            rewardState: "pending",
            investedAmount: 0,
            reward: 0,
            attributedAt: "2026-12-01T00:00:00Z",
          },
        ]}
        filterTab="all"
        onFilterTabChange={() => {}}
        onReverseReward={onReverse}
        isLoading={false}
      />
    );
    fireEvent.click(screen.getByTestId("reverse-reward-btn-ref-1"));
    expect(onReverse).toHaveBeenCalledWith("ref-1", expect.any(String));
  });
});
