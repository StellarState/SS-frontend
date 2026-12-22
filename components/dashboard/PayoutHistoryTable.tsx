"use client";

import { useState } from "react";
import { useInvestorPayouts } from "@/hooks/useInvestorPayouts";
import { useWithholding } from "@/hooks/useWithholding";
import type { PayoutRecord } from "@/lib/api/investments";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TxHash } from "@/components/ui/tx-hash";
import { Money, ExchangeRateDisclaimer } from "@/components/currency";
import { PayoutDetailsDrawer } from "@/components/dashboard/PayoutDetailsDrawer";
import { downloadPayoutsCsv } from "@/lib/payoutExport";
import { withholdingForPayout, formatStellarAmount } from "@/lib/withholding";
import { DataTable } from "@/components/ui/data-table";

/** Shared payout history table, used on the dashboard and in the portfolio tab. */
export function PayoutHistoryTable() {
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError } =
    useInvestorPayouts();
  const { data: settings } = useWithholding();
  const [selected, setSelected] = useState<PayoutRecord | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const allPayouts = data?.pages.flatMap((page) => page.payouts) ?? [];

  if (isLoading) {
    return (
      <div className="space-y-3" data-testid="payout-history-loading">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={`placeholder-${i}`} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <p className="py-8 text-center text-red-500">
        Failed to load payout history.
      </p>
    );
  }

  if (allPayouts.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground" data-testid="empty-payouts">
        No payouts yet
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          data-testid="export-csv-button"
          onClick={() => downloadPayoutsCsv(allPayouts, settings)}
        >
          Export CSV
        </Button>
      </div>
      <div className="overflow-x-auto rounded-md border bg-card">
        <ExchangeRateDisclaimer className="px-3 pt-3" />
        <DataTable
          caption="Payout history"
          testId="payout-history-table"
          data={allPayouts}
          getRowId={(row) => `${row.invoiceId}-${row.settledAt}`}
          rowTestId={(row) => `payout-row-${row.invoiceId}`}
          onRowClick={(row) => { setSelected(row); setDrawerOpen(true); }}
          rowClassName={(row) => row.amountReceived < row.amountInvested ? "bg-amber-500/15 text-amber-950 dark:text-amber-200 font-medium" : "hover:bg-muted/30"}
          columns={[
            { id: "invoice", label: "Invoice ID", header: "Invoice ID", cell: (row) => row.invoiceId },
            { id: "seller", label: "Seller Name", header: "Seller Name", sortable: true, sortValue: (row) => row.sellerName, cell: (row) => row.sellerName },
            { id: "invested", label: "Amount Invested", header: "Amount Invested", sortable: true, sortValue: (row) => row.amountInvested, cell: (row) => <Money xlm={row.amountInvested} xlmText={`${row.amountInvested.toLocaleString()} XLM`} /> },
            { id: "received", label: "Amount Received", header: "Amount Received", sortable: true, sortValue: (row) => row.amountReceived, cellClassName: "font-semibold", cell: (row) => <Money xlm={row.amountReceived} xlmText={`${row.amountReceived.toLocaleString()} XLM`} /> },
            { id: "yield", label: "Yield", header: "Yield", sortable: true, sortValue: (row) => row.yield, cell: (row) => `${row.yield}%` },
            { id: "withheld", label: "Withheld", header: "Withheld", cellClassName: "tabular-nums", cell: (row) => { const breakdown = withholdingForPayout(row, settings); return <span data-testid={`payout-withheld-${row.invoiceId}`}>{breakdown ? formatStellarAmount(breakdown.withheld) : "0.0000000"}</span>; } },
            { id: "settled", label: "Settled At", header: "Settled At", sortable: true, sortValue: (row) => row.settledAt, cellClassName: "text-muted-foreground", cell: (row) => new Date(row.settledAt).toLocaleDateString() },
            { id: "tx", label: "Transaction", header: "Transaction", cell: (row) => row.transaction_hash || row.transactionHash ? (<TxHash hash={(row.transaction_hash ?? row.transactionHash) as string} className="text-xs" testId={`payout-tx-${row.invoiceId}`} />) : (<span className="text-muted-foreground">—</span>) },
          ]}
        />
      </div>

      {hasNextPage && (
        <div className="text-center pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            data-testid="payouts-load-next"
          >
            {isFetchingNextPage ? "Loading..." : "Load Next Page"}
          </Button>
        </div>
      )}

      <PayoutDetailsDrawer payout={selected} open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  );
}
