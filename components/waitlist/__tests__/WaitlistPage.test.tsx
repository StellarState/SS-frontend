import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WaitlistPage } from "../WaitlistPage";
import type { WaitlistStatus } from "@/lib/api/waitlist";

vi.mock("@/context/WalletContext", () => ({
  useWallet: () => ({ address: "GWALLETADDRESS", isConnected: true }),
}));

const status: WaitlistStatus = {
  queuePosition: 42,
  totalQueue: 500,
  estimatedAccessDate: "2027-01-15",
  referralCount: 3,
  referralCode: "SERVER-CODE",
  referralsToNextTier: 2,
};

describe("WaitlistPage (#818)", () => {
  it("shows loading, then API values with a server-code referral link", async () => {
    render(<WaitlistPage loadStatus={vi.fn().mockResolvedValue(status)} />);
    expect(screen.getByTestId("waitlist-loading")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("42")).toBeInTheDocument());
    expect(screen.getByText(/of 500 total/)).toBeInTheDocument();
    const link = screen.getByLabelText(/Your referral link/) as HTMLInputElement;
    expect(link.value).toContain("ref=SERVER-CODE");
    expect(link.value).not.toContain("GWALLET");
  });

  it("shows join action for unregistered wallets and refreshes after joining", async () => {
    const loadStatus = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValue(status);
    const onJoin = vi.fn().mockResolvedValue(status);
    render(<WaitlistPage loadStatus={loadStatus} onJoin={onJoin} />);
    await waitFor(() => expect(screen.getByTestId("waitlist-join")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("waitlist-join"));
    await waitFor(() => expect(screen.getByText("42")).toBeInTheDocument());
    expect(onJoin).toHaveBeenCalledWith("GWALLETADDRESS");
    expect(loadStatus).toHaveBeenCalledTimes(2);
  });

  it("shows a clear error with retry", async () => {
    const loadStatus = vi
      .fn()
      .mockRejectedValueOnce(new Error("waitlist API down"))
      .mockResolvedValue(status);
    render(<WaitlistPage loadStatus={loadStatus} />);
    await waitFor(() =>
      expect(screen.getByTestId("waitlist-error")).toHaveTextContent("waitlist API down"),
    );
    fireEvent.click(screen.getByTestId("waitlist-retry"));
    await waitFor(() => expect(screen.getByText("42")).toBeInTheDocument());
  });

  it("refresh button reloads status after referrals", async () => {
    const loadStatus = vi
      .fn()
      .mockResolvedValueOnce(status)
      .mockResolvedValue({ ...status, referralCount: 4, queuePosition: 40 });
    render(<WaitlistPage loadStatus={loadStatus} />);
    await waitFor(() => expect(screen.getByText("42")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("waitlist-refresh"));
    await waitFor(() => expect(screen.getByText("40")).toBeInTheDocument());
  });
});
