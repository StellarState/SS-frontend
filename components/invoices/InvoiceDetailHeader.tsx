"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { InvoiceBackButton } from "@/components/invoices/InvoiceBackButton";
import { InvoiceStatusBadge } from "@/components/invoices/InvoiceStatusBadge";
import { DebtorStatusBadge } from "@/components/debtor/DebtorStatusBadge";
import { DaysRemainingBadge } from "@/components/invoices/DaysRemaining";
import { WatchlistButton } from "@/components/invoices/WatchlistButton";
import { ShareInvoiceButton } from "@/components/invoices/ShareInvoiceButton";
import { InvoiceFraudReport } from "@/components/invoices/InvoiceFraudReport";
import { CurrencyToggle } from "@/components/layout/CurrencyToggle";
import { truncateAddress } from "@/lib/stellar";
import type { InvoiceDetail } from "@/lib/api/types";

interface InvoiceDetailHeaderProps {
  invoice: InvoiceDetail;
  isQualifyingInvestor: boolean;
  walletAddress: string | null;
}

export function InvoiceDetailHeader({
  invoice,
  isQualifyingInvestor,
  walletAddress,
}: InvoiceDetailHeaderProps) {
  const { t } = useTranslation();

  if (invoice.status === "defaulted") {
    return (
      <Card data-testid="invoice-detail-header">
        <CardHeader>
          <div className="flex min-w-0 items-center gap-2">
            <InvoiceBackButton />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold" data-testid="invoice-title">
                {invoice.title}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground" data-testid="invoice-issuer">
                {t("invoice.issuer")}{" "}
                <Link
                  href={`/issuers/${encodeURIComponent(invoice.seller)}`}
                  className="font-mono hover:underline"
                >
                  {truncateAddress(invoice.seller)}
                </Link>
              </p>
            </div>
          </div>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card data-testid="invoice-detail-header">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <InvoiceBackButton />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold" data-testid="invoice-title">
                {invoice.title}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground" data-testid="invoice-issuer">
                {t("invoice.issuer")}{" "}
                <Link
                  href={`/issuers/${encodeURIComponent(invoice.seller)}`}
                  data-testid="issuer-profile-link"
                  className="font-mono hover:underline"
                >
                  {truncateAddress(invoice.seller)}
                </Link>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <CurrencyToggle showRate={false} />
            <InvoiceStatusBadge status={invoice.status} />
            <DebtorStatusBadge debtorHash={invoice.debtor_hash ?? invoice.debtor_id} />
            <DaysRemainingBadge dueDate={invoice.due_date} status={invoice.status} />
            <WatchlistButton invoiceId={invoice.id} />
            <ShareInvoiceButton invoiceId={invoice.id} title={invoice.title} />
            <InvoiceFraudReport invoiceId={invoice.id} isInvestor={isQualifyingInvestor} />
          </div>
        </div>
        {invoice.description && (
          <p className="pt-2 text-sm text-muted-foreground" data-testid="invoice-description">
            {invoice.description}
          </p>
        )}
      </CardHeader>
    </Card>
  );
}
