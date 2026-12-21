import type { ActivityResponse, PortfolioResponse } from "@/lib/api";
import { makeInvestment } from "@/lib/testing/factories";

export const mockPortfolioResponse: PortfolioResponse = {
  positions: [
    makeInvestment({
      invoice_id: "inv-100",
      invoice_title: "Solar Farm Receivable",
      committed_amount: 1_500,
      status: "active",
    }),
    makeInvestment({
      invoice_id: "inv-101",
      invoice_title: "Agri-Export Supply Chain",
      committed_amount: 2_000,
      status: "settled",
    }),
  ],
};

export const mockActivityResponse: ActivityResponse = {
  events: [
    {
      id: "act-1",
      type: "investment",
      invoice_id: "inv-100",
      invoice_title: "Solar Farm Receivable",
      amount: 1_500,
      timestamp: "2026-01-10T12:00:00.000Z",
    },
  ],
  has_more: false,
  next_cursor: null,
};
