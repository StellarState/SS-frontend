import { http, HttpResponse } from "msw";
import {
  mockInvoiceDetailById,
  mockInvoicesResponse,
} from "../fixtures/invoices";

export const invoiceHandlers = [
  http.get("*/api/invoices", () => {
    return HttpResponse.json(mockInvoicesResponse);
  }),

  http.get("*/api/invoices/:id", ({ params }) => {
    const id = String(params.id);
    const detail = mockInvoiceDetailById[id];
    if (!detail) {
      return HttpResponse.json(
        { message: `Invoice ${id} not found` },
        { status: 404 },
      );
    }
    return HttpResponse.json(detail);
  }),

  http.post("*/api/invoices/:id/invest", async ({ params, request }) => {
    const id = String(params.id);
    const body = (await request.json().catch(() => ({}))) as {
      amount?: number;
    };
    return HttpResponse.json({
      invoice_id: id,
      amount: body.amount ?? 500,
      tx_hash: "mock-tx-hash-invest",
      status: "confirmed",
    });
  }),
];
