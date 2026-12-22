import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PlatformTransaction } from "@/lib/api/wallet";
import * as txHash from "@/components/ui/tx-hash";
import { TransactionAuditTimeline } from "../TransactionAuditTimeline";

const transaction: PlatformTransaction = {
  id: "transaction-1",
  type: "settle",
  amount: 1,
  currency: "XLM",
  status: "pending",
  createdAt: "2026-12-18T08:00:00Z",
  txHash: null,
};

describe("transaction audit timeline", () => {
  it.each([
    ["pending", "Transaction pending"],
    ["failed", "Transaction failed"],
  ] as const)("shows %s without inventing missing stage timestamps", (status, label) => {
    render(<TransactionAuditTimeline transaction={{ ...transaction, status }} network="testnet" />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getAllByText("Awaiting audit record")).toHaveLength(4);
  });

  it("shows settlement evidence and preserves disclosure during updates", async () => {
    const hash = "a".repeat(64);
    const timestamp = "2026-12-18T08:04:00Z";
    const copy = vi.spyOn(txHash, "copyToClipboard").mockResolvedValue(true);
    const view = render(<TransactionAuditTimeline transaction={transaction} network="mainnet" />);
    const disclosure = screen.getByText("Audit timeline").closest("details")!;
    disclosure.open = true;
    view.rerender(
      <TransactionAuditTimeline
        network="mainnet"
        transaction={{
          ...transaction,
          status: "success",
          audit: { settled: { timestamp, hash, eventName: "invoice_settled" } },
          diagnosticId: "diag_audit_1",
        }}
      />,
    );
    expect(disclosure.open).toBe(true);
    expect(screen.getByText("invoice_settled").parentElement?.querySelector("time"))
      .toHaveAttribute("datetime", timestamp);
    expect(screen.getByRole("link", { name: /stellar expert/i }))
      .toHaveAttribute("href", `https://stellar.expert/explorer/public/tx/${hash}`);
    fireEvent.click(screen.getByRole("button", { name: "Copy diagnostic ID" }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith("diag_audit_1"));
    copy.mockRestore();
  });
});
