"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent } from "@/lib/format";
import { Money } from "@/components/currency";
import { InvoiceStatusBadge } from "@/components/invoices/InvoiceStatusBadge";
import { formatDate, type IssuerInvoice } from "@/lib/issuers";
import { DataTable } from "@/components/ui/data-table";

interface InvoiceHistoryTableProps {
  invoices: IssuerInvoice[];
  isLoading?: boolean;
}

function HistorySkeleton() {
  return (
    <div className="space-y-3" data-testid="invoice-history-loading">
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={`placeholder-${i}`} className="h-10 w-full" />
      ))}
    </div>
  );
}

/**
 * Full invoice history for an issuer, newest maturity first. Settled rows carry
 * their repayment outcome so the track record is auditable row by row.
 */
export function InvoiceHistoryTable({ invoices, isLoading = false }: InvoiceHistoryTableProps) {
  const sorted = [...invoices].sort(
    (a, b) => new Date(b.maturity_date).getTime() - new Date(a.maturity_date).getTime()
  );

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">Invoice history</h2>
        <p className="text-sm text-muted-foreground">
          Every invoice this issuer has published.
        </p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <HistorySkeleton />
        ) : sorted.length === 0 ? (
          <p data-testid="invoice-history-empty" className="py-6 text-center text-sm text-muted-foreground">
            This issuer has not published any invoices yet.
          </p>
        ) : (
          <DataTable
            caption="Invoice history"
            testId="invoice-history-table"
            data={sorted}
            getRowId={(invoice) => invoice.id}
            rowTestId={(invoice) => `history-row-${invoice.id}`}
            pageSize={10}
            initialSort={{ columnId: "maturity", direction: "desc" }}
            columns={[
              { id: "title", label: "Title", header: "Title", sortable: true, sortValue: (invoice) => invoice.title, cellClassName: "font-medium", cell: (invoice) => invoice.title },
              { id: "face", label: "Face value", header: "Face value", align: "right", sortable: true, sortValue: (invoice) => invoice.face_value, cellClassName: "tabular-nums", cell: (invoice) => <Money xlm={invoice.face_value} /> },
              { id: "yield", label: "Yield", header: "Yield", align: "right", sortable: true, sortValue: (invoice) => invoice.yield_percentage, cellClassName: "tabular-nums", cell: (invoice) => formatPercent(invoice.yield_percentage) },
              { id: "status", label: "Status", header: "Status", cell: (invoice) => <InvoiceStatusBadge status={invoice.status} /> },
              { id: "maturity", label: "Maturity", header: "Maturity", sortable: true, sortValue: (invoice) => invoice.maturity_date, cellClassName: "tabular-nums", cell: (invoice) => formatDate(invoice.maturity_date) },
              { id: "settlement", label: "Settlement", header: "Settlement", cell: (invoice) => invoice.settlement?.outcome ? (
                <span data-testid={`settlement-outcome-${invoice.id}`} className={invoice.settlement.outcome === "on_time" ? "text-xs font-medium text-green-700" : "text-xs font-medium text-muted-foreground"}>
                  {invoice.settlement.outcome === "on_time" ? "On time" : invoice.settlement.outcome === "late" ? "Late" : "Defaulted"}
                </span>
              ) : (<span className="text-xs text-muted-foreground">—</span>) },
            ]}
          />
        )}
      </CardContent>
    </Card>
  );
}
