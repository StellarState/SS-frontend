import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { InvoiceSubmissionForm } from "../InvoiceSubmissionForm";

const mockPush = vi.fn();
const mockPublishInvoice = vi.fn();
const mockUploadDocument = vi.fn();
const mockExtract = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, back: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ jwt: "test-jwt" }),
}));

vi.mock("@/hooks/useInvoiceExtraction", () => ({
  useInvoiceExtraction: () => ({
    result: null,
    isExtracting: false,
    extract: mockExtract,
  }),
}));

vi.mock("@/lib/api/invoices", () => ({
  uploadDocumentToIpfs: (...args: unknown[]) => mockUploadDocument(...args),
  publishInvoice: (...args: unknown[]) => mockPublishInvoice(...args),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/components/invoices/DocumentUpload", () => ({
  DocumentUpload: ({ onUpload }: { onUpload: (file: File) => void }) => (
    <button
      type="button"
      data-testid="mock-document-upload"
      onClick={() => onUpload(new File(["x"], "invoice.pdf", { type: "application/pdf" }))}
    >
      Upload
    </button>
  ),
}));

vi.mock("@/components/invoices/ExtractionReview", () => ({
  ExtractionReview: () => null,
}));

function fillStep1() {
  fireEvent.change(screen.getByLabelText(/invoice title/i), {
    target: { value: "Q3 Supply Invoice" },
  });
  fireEvent.change(screen.getByLabelText(/debtor name/i), {
    target: { value: "Acme Corp" },
  });
  fireEvent.change(screen.getByLabelText(/due date/i), {
    target: { value: "2027-06-01" },
  });
  fireEvent.change(screen.getByLabelText(/invoice number/i), {
    target: { value: "INV-2026-0042" },
  });
}

function fillStep2() {
  fireEvent.change(screen.getByLabelText(/face value/i), {
    target: { value: "50000" },
  });
  fireEvent.change(screen.getByLabelText(/yield \(%\)/i), {
    target: { value: "8.5" },
  });
  fireEvent.change(screen.getByLabelText(/minimum investment/i), {
    target: { value: "500" },
  });
  fireEvent.change(screen.getByLabelText(/maturity date/i), {
    target: { value: "2027-06-01" },
  });
}

async function advanceToStep3() {
  fillStep1();
  fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
  await screen.findByLabelText(/face value/i);
  fillStep2();
  fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
  await screen.findByTestId("mock-document-upload");
}

describe("InvoiceSubmissionForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUploadDocument.mockResolvedValue({ cid: "ipfs://bafytest" });
    mockPublishInvoice.mockResolvedValue({ id: "inv-new" });
    mockExtract.mockResolvedValue(null);
  });

  it("shows validation messages for empty required fields on step 1", async () => {
    render(<InvoiceSubmissionForm />);

    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    expect(await screen.findByText("Invoice title is required")).toBeInTheDocument();
    expect(screen.getByText("Debtor name is required")).toBeInTheDocument();
    expect(screen.getByText("Due date is required")).toBeInTheDocument();
    expect(screen.getByText("Invoice number is required")).toBeInTheDocument();
  });

  it("does not advance to step 2 when step 1 is invalid", async () => {
    render(<InvoiceSubmissionForm />);

    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    await screen.findByText("Invoice title is required");
    expect(screen.queryByLabelText(/face value/i)).not.toBeInTheDocument();
  });

  it("shows validation messages for empty required fields on step 2", async () => {
    render(<InvoiceSubmissionForm />);

    fillStep1();
    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    expect(await screen.findByLabelText(/face value/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    expect(await screen.findByText("Face value is required")).toBeInTheDocument();
    expect(screen.getByText("Yield is required")).toBeInTheDocument();
    expect(screen.getByText("Minimum investment is required")).toBeInTheDocument();
    expect(screen.getByText("Maturity date is required")).toBeInTheDocument();
  });

  it("rejects a non-positive face value", async () => {
    render(<InvoiceSubmissionForm />);

    fillStep1();
    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    await screen.findByLabelText(/face value/i);

    fireEvent.change(screen.getByLabelText(/face value/i), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    expect(await screen.findByText("Must be greater than 0")).toBeInTheDocument();
  });

  it("rejects a yield outside 0-100", async () => {
    render(<InvoiceSubmissionForm />);

    fillStep1();
    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    await screen.findByLabelText(/face value/i);

    fireEvent.change(screen.getByLabelText(/yield \(%\)/i), { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    expect(
      await screen.findByText("Yield must be between 0 and 100"),
    ).toBeInTheDocument();
  });

  it("disables the step 3 Next button while a document upload is in flight", async () => {
    let resolveUpload: (value: { cid: string }) => void = () => {};
    mockUploadDocument.mockImplementation(
      () => new Promise((resolve) => { resolveUpload = resolve; }),
    );

    render(<InvoiceSubmissionForm />);
    await advanceToStep3();

    fireEvent.click(screen.getByTestId("mock-document-upload"));

    const nextBtn = screen.getByRole("button", { name: /^next$/i });
    await waitFor(() => expect(nextBtn).toBeDisabled());

    resolveUpload({ cid: "ipfs://bafytest" });

    await waitFor(() => expect(nextBtn).toBeEnabled());
  });

  it("advances to review and disables Submit Invoice while publishing", async () => {
    let resolvePublish: (value: { id: string }) => void = () => {};
    mockPublishInvoice.mockImplementation(
      () => new Promise((resolve) => { resolvePublish = resolve; }),
    );

    render(<InvoiceSubmissionForm />);
    await advanceToStep3();

    fireEvent.click(screen.getByTestId("mock-document-upload"));
    await waitFor(() => expect(mockUploadDocument).toHaveBeenCalled());

    const nextBtn = await screen.findByRole("button", { name: /^next$/i });
    await waitFor(() => expect(nextBtn).toBeEnabled());
    fireEvent.click(nextBtn);

    const submitBtn = await screen.findByRole("button", { name: /submit invoice/i });
    fireEvent.click(submitBtn);

    await waitFor(() => expect(submitBtn).toBeDisabled());

    resolvePublish({ id: "inv-new" });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/seller?invoiceId=inv-new");
    });
  });
});
