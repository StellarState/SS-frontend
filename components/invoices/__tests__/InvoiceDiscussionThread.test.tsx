import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { InvoiceDiscussionThread } from "@/components/invoices/InvoiceDiscussionThread";
import type { DiscussionThread } from "@/lib/discussion";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

describe("InvoiceDiscussionThread Component (#661, #829)", () => {
  const issuer = "GISSUER_ABCDEF123456789";
  const investor = "GINVESTOR_XYZ987654321";

  const sampleThreads: DiscussionThread[] = [
    {
      id: "th-1",
      invoiceId: "inv-test",
      title: "Warehouse storage inspection",
      authorAddress: investor,
      isResolved: false,
      createdAt: "2026-07-01T10:00:00Z",
      comments: [
        {
          id: "cm-1",
          threadId: "th-1",
          invoiceId: "inv-test",
          authorAddress: investor,
          isIssuer: false,
          content: "Was the warehouse storage temperature verified?",
          createdAt: "2026-07-01T10:00:00Z",
          isReported: false,
          moderationStatus: "approved",
        },
      ],
    },
    {
      id: "th-2",
      invoiceId: "inv-test",
      title: "Invoice settlement currency",
      authorAddress: investor,
      isResolved: true,
      resolvedAt: "2026-07-02T10:00:00Z",
      resolvedBy: issuer,
      createdAt: "2026-07-01T12:00:00Z",
      comments: [
        {
          id: "cm-2",
          threadId: "th-2",
          invoiceId: "inv-test",
          authorAddress: investor,
          isIssuer: false,
          content: "Does settlement happen in XLM or USDC?",
          createdAt: "2026-07-01T12:00:00Z",
          isReported: false,
          moderationStatus: "approved",
        },
        {
          id: "cm-3",
          threadId: "th-2",
          invoiceId: "inv-test",
          authorAddress: issuer,
          isIssuer: true,
          content: "All settlements execute in XLM on-chain.",
          createdAt: "2026-07-01T12:30:00Z",
          isReported: false,
          moderationStatus: "approved",
        },
      ],
    },
  ];

  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders thread list, issuer verified badge, and resolved status", () => {
    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
        initialThreads={sampleThreads}
      />,
    );

    expect(screen.getByText("Warehouse storage inspection")).toBeInTheDocument();
    expect(screen.getByTestId("issuer-verified-badge")).toBeInTheDocument();
    expect(screen.getAllByTestId("resolved-badge")).toHaveLength(1);
  });

  it("filters threads by tabs and searches across all threads", () => {
    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
        initialThreads={sampleThreads}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /resolved/i }));
    expect(screen.queryByText("Warehouse storage inspection")).not.toBeInTheDocument();
    expect(screen.getByText("Invoice settlement currency")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /all/i }));
    fireEvent.change(screen.getByTestId("discussion-search-input"), {
      target: { value: "xlm" },
    });
    expect(screen.getByText("Invoice settlement currency")).toBeInTheDocument();
    expect(screen.queryByText("Warehouse storage inspection")).not.toBeInTheDocument();
  });

  it("posts a new thread through the backend", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          id: "th-9",
          invoice_id: "inv-test",
          title: "Port Customs Fee",
          author_address: investor,
          is_resolved: false,
          created_at: "2026-07-03T10:00:00Z",
          comments: [
            {
              id: "cm-9",
              thread_id: "th-9",
              invoice_id: "inv-test",
              author_address: investor,
              is_issuer: false,
              content: "Who covers port clearance charges?",
              created_at: "2026-07-03T10:00:00Z",
              is_reported: false,
              moderation_status: "approved",
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
        initialThreads={sampleThreads}
      />,
    );

    fireEvent.click(screen.getByTestId("new-thread-btn"));
    fireEvent.change(screen.getByTestId("thread-title-input"), {
      target: { value: "Port Customs Fee" },
    });
    fireEvent.change(screen.getByTestId("thread-content-input"), {
      target: { value: "Who covers port clearance charges?" },
    });
    fireEvent.click(screen.getByTestId("submit-thread-btn"));

    await waitFor(() => {
      expect(screen.getByText("Port Customs Fee")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/invoices/inv-test/discussions"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("keeps the draft when posting fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(500, {})));

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
        initialThreads={sampleThreads}
      />,
    );

    fireEvent.click(screen.getByTestId("new-thread-btn"));
    fireEvent.change(screen.getByTestId("thread-title-input"), {
      target: { value: "Port Customs Fee" },
    });
    fireEvent.change(screen.getByTestId("thread-content-input"), {
      target: { value: "Who covers port clearance charges?" },
    });
    fireEvent.click(screen.getByTestId("submit-thread-btn"));

    expect(await screen.findByTestId("discussion-post-error")).toBeInTheDocument();
    expect(screen.getByTestId("thread-title-input")).toHaveValue("Port Customs Fee");
    expect(screen.getByTestId("thread-content-input")).toHaveValue(
      "Who covers port clearance charges?",
    );
  });

  it("lets the author edit and delete their own comment", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          id: "cm-1",
          thread_id: "th-1",
          invoice_id: "inv-test",
          author_address: investor,
          is_issuer: false,
          content: "Updated question text",
          created_at: "2026-07-01T10:00:00Z",
          is_reported: false,
          moderation_status: "approved",
        }),
      )
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
        initialThreads={sampleThreads}
      />,
    );

    fireEvent.click(screen.getByTestId("edit-btn-cm-1"));
    fireEvent.change(screen.getByTestId("edit-input-cm-1"), {
      target: { value: "Updated question text" },
    });
    fireEvent.click(screen.getByTestId("save-edit-cm-1"));

    await waitFor(() => {
      expect(screen.getByTestId("comment-content-cm-1")).toHaveTextContent(
        "Updated question text",
      );
    });

    fireEvent.click(screen.getByTestId("delete-btn-cm-1"));
    await waitFor(() => {
      expect(screen.queryByTestId("comment-cm-1")).not.toBeInTheDocument();
    });
  });

  it("hides edit and delete from everyone except the author", () => {
    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={issuer}
        initialThreads={sampleThreads}
      />,
    );

    expect(screen.queryByTestId("edit-btn-cm-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("delete-btn-cm-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("edit-btn-cm-3")).toBeInTheDocument();
    expect(screen.getByTestId("delete-btn-cm-3")).toBeInTheDocument();
  });

  it("renders comment content safely", () => {
    const unsafe: DiscussionThread[] = [
      {
        id: "th-x",
        invoiceId: "inv-test",
        title: "Unsafe",
        authorAddress: investor,
        isResolved: false,
        createdAt: "2026-07-01T10:00:00Z",
        comments: [
          {
            id: "cm-x",
            threadId: "th-x",
            invoiceId: "inv-test",
            authorAddress: investor,
            isIssuer: false,
            content: '<img src=x onerror=alert(1)> hello',
            createdAt: "2026-07-01T10:00:00Z",
            isReported: false,
            moderationStatus: "approved",
          },
        ],
      },
    ];

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
        initialThreads={unsafe}
      />,
    );

    const content = screen.getByTestId("comment-content-cm-x");
    expect(content.textContent).toBe("hello");
    expect(content.querySelector("img")).toBeNull();
  });

  it("loads threads from the backend and supports refresh", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          items: [
            {
              id: "th-1",
              invoice_id: "inv-test",
              title: "Remote thread",
              author_address: investor,
              is_resolved: false,
              created_at: "2026-07-01T10:00:00Z",
              comments: [],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(respond(200, { items: [] }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={investor}
      />,
    );

    expect(await screen.findByText("Remote thread")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("refresh-discussions"));
    await waitFor(() => {
      expect(screen.queryByText("Remote thread")).not.toBeInTheDocument();
    });
  });

  it("allows issuer to mark thread as resolved", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          id: "th-1",
          invoice_id: "inv-test",
          title: "Warehouse storage inspection",
          author_address: investor,
          is_resolved: true,
          resolved_at: "2026-07-02T10:00:00Z",
          resolved_by: issuer,
          created_at: "2026-07-01T10:00:00Z",
          comments: [],
        }),
      ),
    );

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress={issuer}
        initialThreads={sampleThreads}
      />,
    );

    fireEvent.click(screen.getByTestId("toggle-resolve-th-1"));

    await waitFor(() => {
      expect(screen.getAllByTestId("resolved-badge")).toHaveLength(2);
    });
  });

  it("supports reporting comments for moderation review", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(204, undefined)));

    render(
      <InvoiceDiscussionThread
        invoiceId="inv-test"
        issuerAddress={issuer}
        currentUserAddress="G_ANOTHER_INVESTOR"
        initialThreads={sampleThreads}
      />,
    );

    fireEvent.click(screen.getByTestId("report-btn-cm-1"));
    fireEvent.change(screen.getByTestId("report-reason-input-cm-1"), {
      target: { value: "Off-topic solicitation" },
    });
    fireEvent.click(screen.getByTestId("confirm-report-cm-1"));

    await waitFor(() => {
      expect(
        screen.getByText(/This comment has been reported and is currently under moderator review/),
      ).toBeInTheDocument();
    });
  });
});
