"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { FileQuestion, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ReturnsCalculator } from "@/components/invoices/ReturnsCalculator";
import { ReturnSimulator } from "@/components/invoices/ReturnSimulator";
import { InvestmentModal } from "@/components/invoices/InvestmentModal";
import { InvoiceNavPanel } from "@/components/invoices/InvoiceNavPanel";
import { useIsKycApproved } from "@/hooks/useKycStatus";
import { useWallet } from "@/context/WalletContext";
import { useDebtorAckBlocked } from "@/components/invoices/DebtorAckPanel";
import { VelocityMeter } from "@/components/investor/VelocityMeter";

export function InvoiceDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" data-testid="invoice-detail-loading">
      <Card>
        <CardHeader>
          <Skeleton className="h-8 w-72" />
          <Skeleton className="mt-2 h-4 w-48" />
        </CardHeader>
      </Card>
      <Card>
        <CardContent className="grid grid-cols-2 gap-4 pt-6 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={`placeholder-${i}`} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-28" />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export function InvoiceNotFound({ invoiceId }: { invoiceId: string }) {
  return (
    <div
      className="rounded-xl border border-dashed p-12 text-center"
      data-testid="invoice-not-found"
      role="alert"
    >
      <FileQuestion className="mx-auto h-10 w-10 text-muted-foreground" />
      <h1 className="mt-4 text-xl font-semibold">Invoice not found</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        We could not find invoice{" "}
        <span className="font-mono" data-testid="invoice-not-found-id">
          {invoiceId}
        </span>
        . It may have been removed, or the link may be incorrect.
      </p>
      <Button asChild className="mt-6">
        <Link href="/marketplace">Back to marketplace</Link>
      </Button>
    </div>
  );
}

export function InvestCallToAction({
  invoiceId,
  minInvestment,
  maxInvestment,
  fundingCap,
  yieldPercentage,
  maturityDate,
  fractionPrice,
  trancheStatus,
  guaranteePercentage,
  coverPercentage,
  collateralAmount,
  debtorId,
}: {
  invoiceId: string;
  minInvestment: number;
  maxInvestment: number;
  fundingCap: number;
  yieldPercentage?: number | null;
  maturityDate: string;
  fractionPrice?: number;
  trancheStatus?: NonNullable<import("@/lib/api").Invoice["tranche_status"]>;
  guaranteePercentage?: number | null;
  coverPercentage?: number | null;
  collateralAmount?: number | null;
  debtorId?: string | null;
}) {
  const [selectedTranche, setSelectedTranche] = useState<1 | 2>(1);
  const { isConnected } = useWallet();
  const { isApproved, isLoading, status } = useIsKycApproved({
    enabled: isConnected,
  });
  const ackBlocked = useDebtorAckBlocked(invoiceId);

  let body: ReactNode;

  if (!isConnected) {
    body = (
      <p className="text-sm text-muted-foreground">
        Connect a wallet to invest in this invoice.
      </p>
    );
  } else if (isLoading) {
    body = <Skeleton className="h-9 w-32" data-testid="invest-cta-loading" />;
  } else if (!isApproved) {
    body = (
      <div>
        <p
          className="flex items-center gap-2 text-sm text-muted-foreground"
          data-testid="invest-hidden-not-approved"
        >
          <ShieldAlert className="h-4 w-4" />
          Investing is available once your KYC is approved.
        </p>
        <p className="mt-1 text-xs text-muted-foreground" data-testid="kyc-status">
          Current KYC status: {status ?? "unknown"}
        </p>
        <Button asChild variant="outline" size="sm" className="mt-3">
          <Link href="/kyc/status">View KYC status</Link>
        </Button>
      </div>
    );
  } else {
    body = (
      <>
        <VelocityMeter />
        {ackBlocked ? null : (
          <InvestmentModal
            invoiceId={invoiceId}
            minInvestment={minInvestment}
            maxInvestment={maxInvestment}
            fundingCap={fundingCap}
            invoiceFaceValue={fundingCap}
            trancheType={trancheStatus ? selectedTranche : undefined}
            debtorId={debtorId}
            enforceAgreement={true}
          />
        )}
        <ReturnsCalculator
          faceValue={fundingCap}
          yieldPercentage={yieldPercentage}
          maturityDate={maturityDate}
          fractionPrice={fractionPrice}
        />
        <ReturnSimulator
          faceValue={fundingCap}
          yieldPercentage={yieldPercentage}
          maturityDate={maturityDate}
          fractionPrice={fractionPrice}
          guaranteePercentage={guaranteePercentage}
          coverPercentage={coverPercentage}
          collateralAmount={collateralAmount}
        />
      </>
    );
  }

  return (
    <Card data-testid="invest-cta">
      <CardContent className="pt-6 space-y-4">
        <InvoiceNavPanel invoiceId={invoiceId} fractionPrice={fractionPrice} />
        {trancheStatus && <div className="grid grid-cols-2 gap-2" role="group" aria-label="Investment tranche" data-testid="tranche-selector">{([1, 2] as const).map((type) => { const senior = type === 1; const fill = senior ? trancheStatus.senior_filled : trancheStatus.junior_filled; const pct = senior ? trancheStatus.senior_pct : trancheStatus.junior_pct; const cap = fundingCap * pct / 100; const rate = (yieldPercentage ?? 0) + (senior ? 0 : trancheStatus.junior_yield_premium_bps / 100); const progress = cap > 0 ? Math.min(100, fill / cap * 100) : 0; return <Button variant="ghost" key={type} type="button" onClick={() => setSelectedTranche(type)} aria-pressed={selectedTranche === type} className={`rounded-md border p-3 text-left ${selectedTranche === type ? "border-primary bg-primary/5" : ""}`}><span className="font-semibold">{senior ? "Senior" : "Junior"}</span><span className="block text-sm">{rate}% yield · {senior ? "Priority repayment" : "Subordinate"}</span><span className="mt-2 block text-xs">{progress.toFixed(1)}% filled</span><span className="mt-1 block h-1.5 overflow-hidden rounded bg-muted"><span className="block h-full bg-primary" style={{ width: `${progress}%` }} /></span></Button>; })}</div>}
        {body}
      </CardContent>
    </Card>
  );
}
