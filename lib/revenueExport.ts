import type { RevenueStats } from "@/hooks/useRevenueStats";

/** Format admin protocol revenue statistics as a CSV string for download. */
export function buildRevenueCsv(data: RevenueStats, startDate: Date): string {
  const rows: Array<Array<string | number>> = [
    ["Revenue Dashboard Export", startDate.toISOString().split("T")[0]],
    [],
    ["Metric", "Value"],
    ["Total Revenue", data.totalRevenue],
    ["Take Rate", `${data.takeRate.toFixed(2)}%`],
    ["Average Invoice Fee", data.avgInvoiceFee],
    ["Invoice Count", data.invoiceCount],
    ["Volume Count", data.volumeCount],
    ["Change vs Previous Period", `${data.changePercentage.toFixed(2)}%`],
    [],
    ["Fee Type", "Amount", "Percentage"],
    ...data.feesByType.map((f) => [
      f.type,
      f.amount,
      `${f.percentage.toFixed(2)}%`,
    ]),
    [],
    ["Top Issuers", "Fees Generated"],
    ...data.topIssuers.map((i) => [i.name, i.fees]),
    [],
    ["Top Investors", "Fees Generated"],
    ...data.topInvestors.map((i) => [i.name, i.fees]),
  ];

  return rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
}
