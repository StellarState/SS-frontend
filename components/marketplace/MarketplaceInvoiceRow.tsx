"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import type { Invoice } from "@/lib/api/types";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FundingProgressBar } from "@/components/invoices/FundingProgressBar";
import { OverdueChip } from "@/components/invoices/OverdueChip";
import { DebtorStatusBadge } from "@/components/debtor/DebtorStatusBadge";
import { Money } from "@/components/currency";
import { NoteIndicator } from "@/components/marketplace/NoteIndicator";
import { BenchmarkChip } from "@/components/marketplace/BenchmarkChip";
import { CompareToggleButton } from "@/components/marketplace/CompareToggleButton";
import { InvoiceTagPills } from "@/components/marketplace/InvoiceTagPills";
import { InvestorDemandMetrics } from "@/components/marketplace/InvestorDemandMetrics";
import { NavChip } from "@/components/marketplace/NavChip";
import { SettlementCountdown } from "@/components/marketplace/SettlementCountdown";
import { WatchlistButton } from "@/components/marketplace/WatchlistButton";
import { Button } from "@/components/ui/button";

export type SortField = "amount" | "due_date" | null;
export type SortDirection = "asc" | "desc";

export function SortHeader({
  label,
  field,
  activeField,
  activeDirection,
  onSort,
}: {
  label: string;
  field: SortField;
  activeField: SortField;
  activeDirection: SortDirection;
  onSort: (field: SortField) => void;
}) {
  const isActive = activeField === field;
  return (
    <Button variant="ghost"
      type="button"
      onClick={() => onSort(field)}
      className="inline-flex items-center gap-1 text-sm font-medium transition-colors hover:text-foreground"
      data-testid={`sort-${field}`}
    >
      {label}
      {isActive && activeDirection === "asc" && <ArrowUp className="size-3" />}
      {isActive && activeDirection === "desc" && <ArrowDown className="size-3" />}
    </Button>
  );
}

export function InvoiceRow({ invoice }: { invoice: Invoice }) {
  return (
    <Card data-testid={`invoice-row-${invoice.id}`}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">{invoice.title}</h3>
          <div className="flex items-center gap-2">
            <Badge variant={invoice.status === "open" ? "default" : "secondary"}>
              {invoice.status}
            </Badge>
            <OverdueChip status={invoice.status} dueDate={invoice.due_date} />
            <DebtorStatusBadge debtorHash={invoice.debtor_hash ?? invoice.debtor_id} />
            <NoteIndicator invoiceId={invoice.id} />
            <WatchlistButton invoiceId={invoice.id} />
          </div>
        </div>
        <InvoiceTagPills invoice={invoice} />
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-4 gap-4 text-sm text-muted-foreground">
          <div>
            <span className="block text-foreground font-medium">
              <Money xlm={invoice.amount} xlmText={`${invoice.amount.toLocaleString()} XLM`} />
            </span>
            Amount
          </div>
          <div>
            <span className="block text-foreground font-medium">
              {invoice.yield_percentage !== undefined ? `${invoice.yield_percentage}%` : "N/A"}
            </span>
            Yield
            <div className="mt-1">
              <BenchmarkChip invoice={invoice} />
            </div>
          </div>
          <div>
            <span className="block text-foreground font-medium">
              <InvestorDemandMetrics
                invoiceId={invoice.id}
                investorCountFallback={invoice.investor_count}
              />
            </span>
            Investors
          </div>
          <div>
            <span className="block text-foreground font-medium">
              <SettlementCountdown
                maturityDate={invoice.due_date}
                settledAt={invoice.status === "settled" ? invoice.settled_at : null}
              />
            </span>
            Maturity
          </div>
        </div>
        <div className="mt-4">
          <FundingProgressBar
            raised={invoice.raised}
            target={invoice.amount}
            investorCount={invoice.investor_count}
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            <NavChip invoiceId={invoice.id} fractionPrice={invoice.fraction_price} />
            <CompareToggleButton invoice={invoice} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
