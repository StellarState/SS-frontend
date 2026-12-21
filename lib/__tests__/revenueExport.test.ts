import { describe, expect, it } from "vitest";
import { buildRevenueCsv } from "../revenueExport";

describe("lib/revenueExport", () => {
  it("formats revenue stats into quoted CSV rows", () => {
    const csv = buildRevenueCsv(
      {
        totalRevenue: 12500,
        takeRate: 2.5,
        avgInvoiceFee: 250,
        invoiceCount: 50,
        volumeCount: 500000,
        changePercentage: 12.34,
        feesByType: [{ type: "settlement_fee", amount: 8000, percentage: 64 }],
        dailyTrends: [],
        topIssuers: [{ address: "G1", name: "Solar Co", fees: 4000 }],
        topInvestors: [{ address: "G2", name: "Fund A", fees: 2000 }],
      },
      new Date("2026-01-15T00:00:00.000Z"),
    );

    expect(csv).toContain('"Revenue Dashboard Export","2026-01-15"');
    expect(csv).toContain('"Total Revenue","12500"');
    expect(csv).toContain('"settlement_fee","8000","64.00%"');
    expect(csv).toContain('"Solar Co","4000"');
    expect(csv).toContain('"Fund A","2000"');
  });
});
