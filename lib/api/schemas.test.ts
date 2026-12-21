import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, ApiValidationError } from "@/lib/api/shared";
import { fetchInvoiceDetail, fetchInvoices } from "@/lib/api/invoices";
import { fetchPortfolio, investInInvoice } from "@/lib/api/investments";
import { fetchInvestorPayouts } from "@/lib/api/payouts";

const { captureMessageMock } = vi.hoisted(() => ({
  captureMessageMock: vi.fn(),
}));

vi.mock("@/src/monitoring/sentry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/src/monitoring/sentry")>();
  return {
    ...actual,
    Sentry: {
      ...actual.Sentry,
      captureMessage: captureMessageMock,
    },
  };
});

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

const VALID_INVOICE = {
  id: "inv-101",
  title: "Acme Logistics Receivable",
  seller: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
  amount: 10_000,
  raised: 4_500,
  investor_count: 12,
  status: "open",
  due_date: "2027-03-01T00:00:00Z",
  has_more: false,
  next_cursor: null,
};

const VALID_INVOICE_DETAIL = {
  ...VALID_INVOICE,
  description: "30-day trade receivable",
  investors: [
    {
      address: "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
      amount: 1_500,
      timestamp: "2026-12-01T00:00:00Z",
    },
  ],
  document_url: "https://example.com/doc.pdf",
};

const VALID_INVEST_RESULT = {
  success: true,
  invested_amount: 500,
  tx_hash: "abc123def456",
};

const VALID_PORTFOLIO = {
  positions: [
    {
      invoice_id: "inv-101",
      invoice_title: "Acme Logistics Receivable",
      committed_amount: 500,
      status: "active",
    },
  ],
};

const VALID_PAYOUTS = {
  payouts: [
    {
      invoiceId: "inv-101",
      sellerName: "Acme Corp",
      amountInvested: 500,
      amountReceived: 540,
      yield: 8,
      settledAt: "2026-12-15T00:00:00Z",
    },
  ],
  has_more: false,
  next_cursor: null,
};

afterEach(() => {
  captureMessageMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("API response Zod validation (#863)", () => {
  it("accepts valid invoice list and detail payloads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        respond(200, {
          invoices: [VALID_INVOICE],
          has_more: false,
          next_cursor: null,
        }),
      ),
    );

    const list = await fetchInvoices();
    expect(list.invoices).toHaveLength(1);
    expect(list.invoices[0].id).toBe("inv-101");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(respond(200, VALID_INVOICE_DETAIL)));
    const detail = await fetchInvoiceDetail("inv-101");
    expect(detail.description).toBe("30-day trade receivable");
  });

  it("accepts valid investment and portfolio payloads", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(respond(200, VALID_INVEST_RESULT)));
    const invest = await investInInvoice("inv-101", 500);
    expect(invest.invested_amount).toBe(500);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(respond(200, VALID_PORTFOLIO)));
    const portfolio = await fetchPortfolio();
    expect(portfolio.positions).toHaveLength(1);
  });

  it("accepts valid payout payloads", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(respond(200, VALID_PAYOUTS)));
    const payouts = await fetchInvestorPayouts();
    expect(payouts.payouts[0].amountReceived).toBe(540);
  });

  it("rejects invalid invoice payload, names the failing field, and reports to Sentry without sensitive data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          invoices: [{ ...VALID_INVOICE, amount: "not-a-number" }],
          has_more: false,
          next_cursor: null,
        }),
      ),
    );

    await expect(fetchInvoices()).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof ApiError &&
        err instanceof ApiValidationError &&
        err.fields.includes("invoices.0.amount") &&
        err.message.includes("invoices.0.amount")
      );
    });

    expect(captureMessageMock).toHaveBeenCalledTimes(1);
    const [msg, context] = captureMessageMock.mock.calls[0] as [string, { extra?: Record<string, unknown> }];
    expect(msg).toContain("invoices.0.amount");
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("not-a-number");
    expect(serialized).not.toContain(VALID_INVOICE.seller);
  });

  it("rejects invalid investment payload and names the failing field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(respond(200, { success: true })),
    );

    await expect(investInInvoice("inv-101", 500)).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof ApiValidationError &&
        err.fields.includes("invested_amount") &&
        err.message.includes("invested_amount")
      );
    });
    expect(captureMessageMock).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid payout payload and names the failing field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          payouts: [{ ...VALID_PAYOUTS.payouts[0], amountReceived: "bad" }],
          has_more: false,
          next_cursor: null,
        }),
      ),
    );

    await expect(fetchInvestorPayouts()).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof ApiValidationError &&
        err.fields.includes("payouts.0.amountReceived") &&
        err.message.includes("payouts.0.amountReceived")
      );
    });
    expect(captureMessageMock).toHaveBeenCalledTimes(1);
  });
});
