import type {
  Invoice,
  InvoiceDetail,
  InvoicesResponse,
} from "@/lib/api";
import { makeInvoice, makeInvoiceDetail } from "@/lib/testing/factories";

export const mockInvoiceList: Invoice[] = [
  makeInvoice({
    id: "inv-100",
    title: "Solar Farm Receivable",
    seller: "GISSUER",
    amount: 50_000,
    raised: 12_500,
    investor_count: 4,
    status: "open",
    yield_percentage: 8.5,
    min_investment: 500,
    invoice_number: "INV-2026-0100",
  }),
  makeInvoice({
    id: "inv-101",
    title: "Agri-Export Supply Chain",
    seller: "GISSUER2",
    amount: 25_000,
    raised: 25_000,
    investor_count: 11,
    status: "funded",
    yield_percentage: 10.2,
    min_investment: 250,
    invoice_number: "INV-2026-0101",
  }),
];

export const mockInvoicesResponse: InvoicesResponse = {
  invoices: mockInvoiceList,
  has_more: false,
  next_cursor: null,
};

export const mockInvoiceDetailById: Record<string, InvoiceDetail> = {
  "inv-100": makeInvoiceDetail({
    ...mockInvoiceList[0],
    description: "Receivable from a solar farm offtake agreement",
    funding_deadline: "2030-01-01T00:00:00.000Z",
  } as Partial<InvoiceDetail>),
  "inv-101": makeInvoiceDetail({
    ...mockInvoiceList[1],
    description: "Export logistics receivable backed by letter of credit",
  } as Partial<InvoiceDetail>),
};
