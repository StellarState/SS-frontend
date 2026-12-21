import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DisputeEvidenceTimeline } from "../DisputeEvidenceTimeline";
import { createMockDispute } from "@/lib/disputeEvidence";

describe("DisputeEvidenceTimeline", () => {
  it("renders SLA age, required action with deadline, and public status", () => {
    render(<DisputeEvidenceTimeline invoiceId="INV-9001" onPersistEvidence={vi.fn().mockResolvedValue(null)} loadPersistedEvidence={vi.fn().mockResolvedValue([])} />);

    expect(screen.getByTestId("dispute-evidence-timeline")).toBeInTheDocument();
    expect(screen.getByTestId("public-status-badge")).toBeInTheDocument();
    expect(screen.getByTestId("sla-age-card")).toBeInTheDocument();
    expect(screen.getByTestId("sla-age-text")).toHaveTextContent(/Days Elapsed/);
    expect(screen.getByTestId("required-action-card")).toBeInTheDocument();
    expect(screen.getByTestId("action-deadline")).toBeInTheDocument();
  });

  it("submits text evidence and renders it in the immutable timeline", async () => {
    render(<DisputeEvidenceTimeline invoiceId="INV-9001" onPersistEvidence={vi.fn().mockResolvedValue(null)} loadPersistedEvidence={vi.fn().mockResolvedValue([])} />);

    const titleInput = screen.getByTestId("input-evidence-title");
    const textArea = screen.getByTestId("textarea-statement-text");
    const submitBtn = screen.getByTestId("submit-evidence-btn");

    fireEvent.change(titleInput, { target: { value: "Notice of Non-Conformance" } });
    fireEvent.change(textArea, {
      target: { value: "Goods were rejected at port due to broken seal." },
    });
    fireEvent.click(submitBtn);

    await waitFor(() =>
      expect(screen.getByText("Notice of Non-Conformance")).toBeInTheDocument()
    );
    expect(
      screen.getByText("Goods were rejected at port due to broken seal.")
    ).toBeInTheDocument();
  });

  it("locks evidence when adjudication begins and prevents new submissions", () => {
    const lockedDispute = createMockDispute(
      "INV-9001",
      "Machinery Invoice",
      "GBZXN7PIRZGNMHGA72ODXR6DTZS657SDNVWYTG52M7NA65I4Q2IT5678",
      "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
      "adjudication"
    );

    render(
      <DisputeEvidenceTimeline
        invoiceId="INV-9001"
        initialDispute={lockedDispute}
        onPersistEvidence={vi.fn().mockResolvedValue(null)}
        loadPersistedEvidence={vi.fn().mockResolvedValue([])}
      />
    );

    expect(screen.getByTestId("adjudication-locked-notice")).toBeInTheDocument();
    expect(screen.getByText(/Evidence Submission Locked \(adjudication\)/)).toBeInTheDocument();
    expect(screen.queryByTestId("evidence-submission-form-card")).not.toBeInTheDocument();
  });

  it("filters confidential evidence from public observers", () => {
    render(
      <DisputeEvidenceTimeline
        invoiceId="INV-9001"
        onPersistEvidence={vi.fn().mockResolvedValue(null)}
        loadPersistedEvidence={vi.fn().mockResolvedValue([])}
        currentUserRole="public"
        currentUserAddress="GD7B7Z43F24TRJ4O5GDT35G3SDGV3N2V3Y4G24DGY254G34G354GT435"
      />
    );

    // Initial mock dispute has 1 confidential file: "Bill of Lading & Signed Delivery Receipt"
    // As public observer, that confidential event should NOT be rendered
    expect(
      screen.queryByText("Bill of Lading & Signed Delivery Receipt")
    ).not.toBeInTheDocument();
  });

  it("blocks upload submission without a file and records only the API CID (#817)", async () => {
    const onUploadFile = vi.fn().mockResolvedValue({
      cid: "bafy-real-cid",
      fileName: "proof.pdf",
      fileMimeType: "application/pdf",
      fileSizeBytes: 1234,
    });
    const onPersistEvidence = vi.fn().mockResolvedValue(null);
    render(
      <DisputeEvidenceTimeline
        invoiceId="INV-9001"
        onUploadFile={onUploadFile}
        onPersistEvidence={onPersistEvidence}
        loadPersistedEvidence={vi.fn().mockResolvedValue([])}
      />
    );
    fireEvent.change(screen.getByTestId("input-evidence-title"), {
      target: { value: "Delivery proof" },
    });
    await userEvent.setup().click(screen.getByTestId("tab-upload-evidence"));
    fireEvent.click(screen.getByTestId("submit-evidence-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("evidence-submission-error")).toHaveTextContent(
        /Choose a file/
      )
    );
    expect(onUploadFile).not.toHaveBeenCalled();

    const file = new File(["proof"], "proof.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("input-evidence-file"), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByTestId("submit-evidence-btn"));
    await waitFor(() => expect(screen.getByText(/bafy-real-cid/)).toBeInTheDocument());
    expect(onPersistEvidence.mock.calls[0][1].payload.fileCid).toBe("bafy-real-cid");
  });

  it("surfaces upload failure and does not persist evidence (#817)", async () => {
    const onPersistEvidence = vi.fn();
    render(
      <DisputeEvidenceTimeline
        invoiceId="INV-9001"
        onUploadFile={vi.fn().mockRejectedValue(new Error("upload down"))}
        onPersistEvidence={onPersistEvidence}
        loadPersistedEvidence={vi.fn().mockResolvedValue([])}
      />
    );
    fireEvent.change(screen.getByTestId("input-evidence-title"), {
      target: { value: "Delivery proof" },
    });
    await userEvent.setup().click(screen.getByTestId("tab-upload-evidence"));
    fireEvent.change(screen.getByTestId("input-evidence-file"), {
      target: { files: [new File(["x"], "proof.pdf", { type: "application/pdf" })] },
    });
    fireEvent.click(screen.getByTestId("submit-evidence-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("evidence-submission-error")).toHaveTextContent("upload down")
    );
    expect(onPersistEvidence).not.toHaveBeenCalled();
  });

  it("blocks attestation when signing fails (#817)", async () => {
    const onPersistEvidence = vi.fn();
    render(
      <DisputeEvidenceTimeline
        invoiceId="INV-9001"
        onSignAttestation={vi.fn().mockRejectedValue(new Error("user rejected signing"))}
        onPersistEvidence={onPersistEvidence}
        loadPersistedEvidence={vi.fn().mockResolvedValue([])}
      />
    );
    fireEvent.change(screen.getByTestId("input-evidence-title"), {
      target: { value: "Attestation" },
    });
    await userEvent.setup().click(screen.getByTestId("tab-attestation-evidence"));
    fireEvent.change(screen.getByTestId("input-attestation-claim"), {
      target: { value: "Wire confirmed" },
    });
    fireEvent.click(screen.getByTestId("submit-evidence-btn"));
    await waitFor(() =>
      expect(screen.getByTestId("evidence-submission-error")).toHaveTextContent(
        "user rejected signing"
      )
    );
    expect(onPersistEvidence).not.toHaveBeenCalled();
  });
});
