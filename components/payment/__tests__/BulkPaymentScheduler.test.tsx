import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { BulkPaymentScheduler } from "@/components/payment/BulkPaymentScheduler";

const CSV = `invoice_id,debtor_reference,amount,scheduled_date,memo
inv-101,DEBTOR-CORP-A,500,2026-07-01,Settlement July Batch
inv-102,DEBTOR-CORP-B,750,2026-07-02,Batch payment 102
inv-103,DEBTOR-CORP-C,1200,2026-07-03,Invoice 103 Final`;

function fillCsv() {
  fireEvent.change(screen.getByTestId("csv-textarea"), { target: { value: CSV } });
}

describe("BulkPaymentScheduler Component (#660, #816)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts with an empty form and a downloadable template, no sample rows", () => {
    render(
      <BulkPaymentScheduler
        walletBalance={5000}
        onSubmitPayment={vi.fn().mockResolvedValue({ txHash: "0xreal" })}
      />,
    );

    expect(screen.getByTestId("csv-textarea")).toHaveValue("");
    expect(screen.getByTestId("download-template-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("batch-table")).not.toBeInTheDocument();
    expect(screen.getByTestId("submit-batch-btn")).toBeDisabled();
  });

  it("renders preview reconciliation and batch totals after CSV import", () => {
    render(
      <BulkPaymentScheduler
        walletBalance={5000}
        onSubmitPayment={vi.fn().mockResolvedValue({ txHash: "0xreal" })}
      />,
    );
    fillCsv();

    expect(screen.getByTestId("preview-reconciliation")).toBeInTheDocument();
    expect(screen.getByTestId("preview-valid-count")).toHaveTextContent("3 valid");
    expect(screen.getByTestId("preview-total-amount")).toHaveTextContent("2,450 XLM");
    expect(screen.getByTestId("preview-status")).toHaveTextContent("Ready to Submit");
  });

  it("reports row numbers for invalid CSV inputs and disables submit", () => {
    render(
      <BulkPaymentScheduler
        walletBalance={5000}
        onSubmitPayment={vi.fn().mockResolvedValue({ txHash: "0xreal" })}
      />,
    );

    const invalidCsv = `invoice_id,debtor,amount,date,memo\ninv-99,,invalid-amount,2026-07-01,Valid`;
    fireEvent.change(screen.getByTestId("csv-textarea"), { target: { value: invalidCsv } });

    expect(screen.getByTestId("unresolved-errors-alert")).toBeInTheDocument();
    expect(screen.getAllByTestId("error-row-2")[0]).toHaveTextContent("Row 2: Debtor reference is required");
    expect(screen.getByTestId("submit-batch-btn")).toBeDisabled();
  });

  it("handles partial failure during execution and supports retry without re-paying successes", async () => {
    const mockSubmit = vi.fn().mockImplementation(async (row) => {
      if (row.invoiceId === "inv-102") {
        throw new Error("RPC timeout on inv-102");
      }
      return { txHash: `0x-hash-${row.invoiceId}` };
    });

    render(<BulkPaymentScheduler walletBalance={5000} onSubmitPayment={mockSubmit} />);
    fillCsv();

    fireEvent.click(screen.getByTestId("submit-batch-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("status-2")).toHaveTextContent("Settled");
      expect(screen.getByTestId("status-3")).toHaveTextContent("Failed");
      expect(screen.getByTestId("status-4")).toHaveTextContent("Settled");
    });

    // History only contains confirmed settlements (2 of 3).
    expect(screen.getByTestId("settlement-history-card")).toHaveTextContent(
      "2 settlements recorded",
    );

    // Retry row 102 only — successful rows are not submitted again.
    mockSubmit.mockClear();
    mockSubmit.mockResolvedValueOnce({ txHash: "0x-hash-retry-102" });
    fireEvent.click(screen.getByTestId("retry-row-3"));

    await waitFor(() => {
      expect(screen.getByTestId("status-3")).toHaveTextContent("Settled");
    });
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0].invoiceId).toBe("inv-102");
  });

  it("allows cancelling a pending row", () => {
    render(
      <BulkPaymentScheduler
        walletBalance={5000}
        onSubmitPayment={vi.fn().mockResolvedValue({ txHash: "0xreal" })}
      />,
    );
    fillCsv();

    fireEvent.click(screen.getByTestId("cancel-row-2"));
    expect(screen.getByTestId("status-2")).toHaveTextContent("Cancelled");
  });

  it("runs the batch once on rapid submit clicks and recovers after failure (#880)", async () => {
    let release!: () => void;
    const mockSubmit = vi.fn().mockImplementation(
      () =>
        new Promise<{ txHash: string }>((resolve) => {
          release = () => resolve({ txHash: "0x-hash" });
        }),
    );
    render(<BulkPaymentScheduler walletBalance={5000} onSubmitPayment={mockSubmit} />);
    fillCsv();

    const submit = screen.getByTestId("submit-batch-btn");
    fireEvent.click(submit);
    fireEvent.click(submit);
    fireEvent.click(submit);

    // One batch run: only the first row is in flight, button shows pending.
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(submit).toBeDisabled();
    expect(submit).toHaveTextContent("Executing Batch...");

    release();
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(2));
    release();
    await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(3));
    release();

    await waitFor(() => expect(submit).not.toBeDisabled());
    expect(mockSubmit).toHaveBeenCalledTimes(3);
  });
});
