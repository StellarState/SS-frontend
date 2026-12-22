"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FundingProgressBar } from "@/components/invoices/FundingProgressBar";
import { FundingThresholdWarningBadge } from "@/components/invoices/FundingThresholdWarningBadge";
import { FundingFailedCard } from "@/components/invoices/FundingFailedCard";
import { SecondaryMarketTabsPanel } from "@/components/invoices/SecondaryMarketTabsPanel";
import { InvoiceDocumentsTab } from "@/components/invoices/InvoiceDocumentsTab";
import { InvestorSocialProof } from "@/components/invoices/InvestorSocialProof";
import { AttestationList } from "@/components/attestations/AttestationList";
import { OrderBookDepthChart } from "@/components/marketplace/OrderBookDepthChart";
import { InvestorDemandMetrics } from "@/components/marketplace/InvestorDemandMetrics";
import { InvoiceClassificationBadges } from "@/components/marketplace/InvoiceClassificationBadges";
import { InvoiceTagPills } from "@/components/marketplace/InvoiceTagPills";
import { SettlementCountdown } from "@/components/marketplace/SettlementCountdown";
import { AnnouncementFeed } from "@/components/invoices/AnnouncementFeed";
import { FundingDepth } from "@/components/marketplace/FundingDepth";
import { SyndicatePanel } from "@/components/invoices/SyndicatePanel";
import { InvoiceNavPanel } from "@/components/invoices/InvoiceNavPanel";
import { truncateAddress } from "@/lib/stellar";
import { Money } from "@/components/currency";
import { DynamicYieldCard } from "@/components/invoices/DynamicYieldCard";
import { UnderwritePanel } from "@/components/underwriting/UnderwritePanel";
import { WithdrawCommitmentModal } from "@/components/invoices/WithdrawCommitmentModal";
import { RateAuctionPanel } from "@/components/invoices/RateAuctionPanel";
import { DebtorAckPanel } from "@/components/invoices/DebtorAckPanel";
import { ExposureMeter } from "@/components/invoices/ExposureMeter";
import { InvoiceNotes } from "@/components/invoices/InvoiceNotes";
import { InvoiceDiscussionThread } from "@/components/invoices/InvoiceDiscussionThread";
import { InvoiceRatingWidget } from "@/components/invoices/InvoiceRatingWidget";
import { ReturnsBreakdown } from "@/components/invoices/ReturnsBreakdown";
import { InvestCallToAction } from "@/components/invoices/InvoiceDetailChrome";
import type { Invoice } from "@/lib/api/types";

interface InvoiceDetailPanelsProps {
  invoice: Invoice;
  minInvestment: number;
  remaining: number;
  isOpenForInvestment: boolean;
  isQualifyingInvestor: boolean;
  investorClaim: number;
  lateInterestAccrued: number;
  isFetching: boolean;
  walletAddress: string | null;
}

export function InvoiceDetailPanels({
  invoice,
  minInvestment,
  remaining,
  isOpenForInvestment,
  isQualifyingInvestor,
  investorClaim,
  lateInterestAccrued,
  isFetching,
  walletAddress: address,
}: InvoiceDetailPanelsProps) {
  return (
    <>
      <Card data-testid="invoice-demand-card">
        <CardContent className="pt-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-muted-foreground">Demand</p>
            <InvestorDemandMetrics
              invoiceId={invoice.id}
              investorCountFallback={invoice.investor_count}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-muted-foreground">
              Time to maturity
            </p>
            <SettlementCountdown
              maturityDate={invoice.due_date}
              settledAt={invoice.settled_at}
              variant="detail"
              labelled
            />
          </div>
          <InvoiceClassificationBadges invoice={invoice} />
          {invoice.tranche_status && <div className="rounded border p-3" data-testid="tranche-status"><p className="font-medium">Tranche status</p><p className="text-sm">Senior {invoice.tranche_status.senior_filled.toLocaleString()} / {invoice.amount * invoice.tranche_status.senior_pct / 100} XLM · Junior {invoice.tranche_status.junior_filled.toLocaleString()} / {invoice.amount * invoice.tranche_status.junior_pct / 100} XLM</p></div>}
          <InvoiceTagPills invoice={invoice} />
        </CardContent>
      </Card>

      {invoice.status === "rejected" &&
      invoice.min_funding_threshold != null &&
      invoice.raised < invoice.min_funding_threshold ? (
        <FundingFailedCard
          raised={invoice.raised}
          minThreshold={invoice.min_funding_threshold}
          closedAt={invoice.due_date}
        />
      ) : (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Funding progress</h2>
          </CardHeader>
          <CardContent>
            <FundingProgressBar
              raised={invoice.raised}
              target={invoice.max_funding_cap ?? invoice.amount}
              minThreshold={invoice.min_funding_threshold}
              investorCount={invoice.investor_count}
            />
            {invoice.status === "open" && (
              <div className="mt-3">
                <FundingThresholdWarningBadge
                  raised={invoice.raised}
                  target={invoice.max_funding_cap ?? invoice.amount}
                  minThreshold={invoice.min_funding_threshold}
                  hoursUntilClose={
                    invoice.due_date
                      ? Math.max(
                          0,
                          (new Date(invoice.due_date).getTime() - Date.now()) /
                            (1000 * 60 * 60)
                        )
                      : null
                  }
                />
              </div>
            )}
            <div className="mt-3">
              <InvestorSocialProof count={invoice.investor_count} />
            </div>
            {isFetching && (
              <p className="mt-2 text-xs text-muted-foreground" data-testid="invoice-refreshing">
                Refreshing…
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <OrderBookDepthChart invoiceId={invoice.id} />
      {invoice.status === "open" && <FundingDepth invoiceId={invoice.id} />}

      <DynamicYieldCard wallet={invoice.seller} invoiceRate={invoice.yield_percentage} />

      <RateAuctionPanel invoiceId={invoice.id} />

      <DebtorAckPanel invoiceId={invoice.id} />
      <ExposureMeter debtorId={invoice.debtor_id ?? invoice.debtor_hash} />

      {isOpenForInvestment ? (
        <InvestCallToAction
          invoiceId={invoice.id}
          minInvestment={minInvestment}
          maxInvestment={remaining}
          fundingCap={invoice.amount}
          yieldPercentage={invoice.yield_percentage}
          maturityDate={invoice.maturity_date ?? invoice.due_date}
          fractionPrice={invoice.fraction_price}
          trancheStatus={invoice.tranche_status ?? undefined}
          guaranteePercentage={invoice.guarantee_percentage}
          coverPercentage={invoice.cover_percentage}
          collateralAmount={invoice.collateral_amount}
          debtorId={invoice.debtor_id ?? invoice.debtor_hash}
        />
      ) : (
        <Card data-testid="invest-cta">
          <CardContent className="pt-6 space-y-4">
            <InvoiceNavPanel invoiceId={invoice.id} fractionPrice={invoice.fraction_price} />
            <p className="text-sm text-muted-foreground" data-testid="invest-unavailable">
              {invoice.status === "settled"
                ? "This invoice has been settled and is no longer open for investment."
                : invoice.status === "funded"
                  ? "This invoice has reached its funding target."
                  : invoice.status === "rejected"
                    ? "This invoice was rejected during review."
                    : invoice.status === "draft"
                      ? "This invoice has not been published yet."
                      : "This invoice is no longer accepting investments."}
            </p>
          </CardContent>
        </Card>
      )}

      {invoice.status === "open" && isQualifyingInvestor && (
        <Card data-testid="withdraw-commitment-card">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
            <p className="text-sm text-muted-foreground">
              Changed your mind? You can withdraw your commitment while the invoice is still raising.
            </p>
            <WithdrawCommitmentModal invoiceId={invoice.id} invoiceTitle={invoice.title} />
          </CardContent>
        </Card>
      )}

      {invoice.status !== "draft" && invoice.status !== "pending" && invoice.status !== "rejected" && (
        <UnderwritePanel invoiceId={invoice.id} invoiceStatus={invoice.status} />
      )}

      <SyndicatePanel invoiceId={invoice.id} />

      <AnnouncementFeed invoiceId={invoice.id} />

      <AttestationList invoiceId={invoice.id} />

      {(invoice.document_url || invoice.documents?.length) ? <InvoiceDocumentsTab
        invoiceId={invoice.id}
        documentUrl={invoice.document_url ?? null}
        additionalDocuments={invoice.documents ?? []}
        invoiceNumber={invoice.invoice_number}
      /> : null}

      {address && <InvoiceNotes invoiceId={invoice.id} />}

      <InvoiceDiscussionThread
        invoiceId={invoice.id}
        issuerAddress={invoice.seller}
        currentUserAddress={address}
      />

      <InvoiceRatingWidget
        invoiceId={invoice.id}
        isEligible={isQualifyingInvestor}
        walletAddress={address}
      />

      {invoice.investors.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Investors</h2>
          </CardHeader>
          <CardContent className="space-y-3">
            {invoice.investors.map((investor) => (
              <div
                key={investor.address}
                className="flex items-center justify-between"
                data-testid={`investor-${investor.address}`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary font-mono text-xs">
                    {investor.address.slice(0, 2)}
                  </div>
                  <div>
                    <p className="font-mono text-sm">{truncateAddress(investor.address)}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(investor.timestamp).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <p className="text-sm font-medium"><Money xlm={investor.amount} xlmText={`${investor.amount.toLocaleString()} XLM`} /></p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {(invoice.status === "settled" || invoice.status === "funded") && (
        <ReturnsBreakdown invoiceId={invoice.id} />
      )}

      {invoice.status === "funded" && (
        <SecondaryMarketTabsPanel invoiceId={invoice.id} walletAddress={address} />
      )}
    </>
  );
}
