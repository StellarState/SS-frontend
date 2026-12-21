import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { InvoiceDocumentsTab } from "@/components/invoices/InvoiceDocumentsTab";

vi.mock("@/components/invoices/DocumentVerificationBadge", () => ({
  DocumentVerificationBadge: () => null,
}));

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <InvoiceDocumentsTab
        invoiceId="inv-7"
        documentUrl={null}
        additionalDocuments={[
          { cid: "ipfs://bafybeitest.pdf", type: "Invoice PDF", file_name: "invoice.pdf", size: 4096 },
        ]}
      />
    </QueryClientProvider>,
  );
}

describe("InvoiceDocumentsTab loading and unavailable states", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows a loading skeleton while the document is being fetched", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(
        () =>
          new Promise(() => {
            // Never resolve — keeps the query in its loading state.
          }),
      ),
    );

    renderTab();

    expect(await screen.findByTestId("document-loading")).toBeInTheDocument();
  });

  it("shows an unavailable state when the document fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, { status: 404, headers: { "content-length": "0" } }),
      ),
    );

    renderTab();

    await waitFor(() => {
      expect(screen.getByTestId("document-unavailable")).toBeInTheDocument();
    });
    expect(screen.getByText(/document could not be loaded/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open directly/i })).toBeInTheDocument();
  });

  it("shows an empty state when no documents are attached", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <InvoiceDocumentsTab invoiceId="inv-8" documentUrl={null} additionalDocuments={[]} />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("documents-empty")).toBeInTheDocument();
  });
});
