"use client";

/**
 * Invoice detail page (issue #376)
 *
 * The canonical view of a single invoice: issuer, financials, funding
 * progress, documents and the invest CTA. The invest CTA is only offered to
 * KYC-approved wallets, and an unknown invoice ID renders a not-found state
 * instead of an error.
 */

import { Card, CardContent } from "@/components/ui/card";
import { DefaultResolutionView } from "@/components/invoices/DefaultResolutionView";
import { InvoiceFinancials } from "@/components/invoices/InvoiceFinancials";
import { CollateralHealthCard } from "@/components/invoices/CollateralHealthCard";
import { InsuranceCoveragePanel } from "@/components/invoices/InsuranceCoveragePanel";
import { InvoiceTermsPanel } from "@/components/invoices/InvoiceTermsPanel";
import { InvoiceMaturitySection } from "@/components/invoices/InvoiceMaturitySection";
import { InvoiceMetaTags } from "@/components/invoices/InvoiceMetaTags";
import { OverdueBanner } from "@/components/invoices/OverdueBanner";
import { SettlementTimeline } from "@/components/invoices/SettlementTimeline";
import { RepaymentTimeline } from "@/components/invoices/RepaymentTimeline";
import { InstallmentSchedule } from "@/components/invoices/InstallmentSchedule";
import { investorProportion } from "@/lib/installments";
import { useLateInterest } from "@/hooks/useLateInterest";
import { useInvoiceStatusPolling } from "@/hooks/useInvoiceStatusPolling";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useProtocolStatus } from "@/hooks/useProtocolStatus";
import { useWallet } from "@/context/WalletContext";
import { isExpired } from "@/components/marketplace";
import { InvoiceBenchmarkCard } from "@/components/invoices/InvoiceBenchmarkCard";
import { InvoiceMaturitySection } from "@/components/invoices/InvoiceMaturitySection";
import { DEFAULT_MIN_INVESTMENT } from "@/lib/invoiceDefaults";
import { ImpactReport } from "@/components/invoices/ImpactReport";
import { AssignmentBanner } from "@/components/invoices/AssignmentBanner";
import { RestructureProposalCard } from "@/components/invoices/RestructureProposalCard";
import { SettleNowButton } from "@/components/invoices/SettleNowButton";
import { RecoursePanel } from "@/components/invoices/RecoursePanel";
import { InvoiceRiskAlert } from "@/components/invoices/InvoiceRiskAlert";
import { InvoiceUnderReviewBanner } from "@/components/invoices/InvoiceFraudReport";
import { InvoiceGreylistStatus } from "@/components/invoices/InvoiceGreylistStatus";
import { WatchWarning } from "@/components/debtor/WatchWarning";
import {
  InvoiceDetailSkeleton,
  InvoiceNotFound,
} from "@/components/invoices/InvoiceDetailChrome";
import { InvoiceDetailHeader } from "@/components/invoices/InvoiceDetailHeader";
import { InvoiceDetailPanels } from "@/components/invoices/InvoiceDetailPanels";
import { Button } from "@/components/ui/button";

function InvoiceDetailSkeleton() {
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

/** Rendered for an invoice ID the API does not know about. */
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

/**
 * The invest CTA. Hidden outright for wallets that have not passed KYC —
 * showing a button that always fails is worse than not offering it.
 *
 * The NAV panel sits inside this card for every branch (#546): fair value
 * against the market price is public information, so it is shown whether or
 * not this particular wallet is allowed to invest.
 */
function InvestCallToAction({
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
  termsVersion,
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
  termsVersion?: string;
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
            termsVersion={termsVersion}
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
export { InvoiceNotFound };

export interface InvoiceDetailViewProps {
  invoiceId: string;
}

export function InvoiceDetailView({ invoiceId }: InvoiceDetailViewProps) {
  const { data: invoice, isLoading, isError, isFetching } = useInvoiceStatusPolling({
    invoiceId,
  });
  const { data: protocolStatus } = useProtocolStatus();
  const { address } = useWallet();
  const lateInterest = useLateInterest(invoice?.id, invoice?.late_penalty_accrued);

  const minInvestment = invoice?.min_investment ?? protocolStatus?.min_investment ?? DEFAULT_MIN_INVESTMENT;

  usePageTitle(invoice?.title ?? null);

  if (isLoading) return <InvoiceDetailSkeleton />;

  if (isError || !invoice) return <InvoiceNotFound invoiceId={invoiceId} />;

  const expired = isExpired(invoice.due_date);
  const remaining = Math.max(0, invoice.amount - invoice.raised);
  const isGreylisted = Boolean(invoice.greylist && (!invoice.greylist.clears_at || new Date(invoice.greylist.clears_at).getTime() > Date.now()));
  const isOpenForInvestment = invoice.status === "open" && !expired && remaining > 0 && !isGreylisted;
  const isQualifyingInvestor = Boolean(
    address && invoice.investors.some((inv) => inv.address === address)
  );
  const investorClaim = address
    ? invoice.investors
        .filter((inv) => inv.address === address)
        .reduce((sum, inv) => sum + inv.amount, 0)
    : 0;

  return (
    <div className="space-y-6">
      <InvoiceMetaTags
        title={invoice.title}
        status={invoice.status}
        amount={invoice.amount}
        invoiceId={invoice.id}
        investorCount={invoice.investor_count}
      />

      {invoice.status === "defaulted" ? (
        <>
          <InvoiceDetailHeader
            invoice={invoice}
            isQualifyingInvestor={isQualifyingInvestor}
            walletAddress={address}
          />
          <DefaultResolutionView invoiceId={invoice.id} connectedAddress={address} />
        </>
      ) : (
        <InvoiceDetailHeader
          invoice={invoice}
          isQualifyingInvestor={isQualifyingInvestor}
          walletAddress={address}
        />
      )}

      <InvoiceTermsPanel invoiceTerms={invoice.terms} version={invoice.terms_version} />
      <InvoiceRiskAlert invoiceId={invoice.id} />
      <InvoiceUnderReviewBanner invoiceId={invoice.id} />
      <InvoiceGreylistStatus greylist={invoice.greylist} />
      <OverdueBanner invoice={invoice} interest={lateInterest} />
      <AssignmentBanner
        invoiceId={invoice.id}
        issuerAddress={invoice.seller}
        walletAddress={address}
        isDisputed={invoice.is_disputed}
        isSettling={invoice.is_settling}
      />
      <WatchWarning debtorHash={invoice.debtor_hash ?? invoice.debtor_id} />

      <InvoiceFinancials
        faceValue={invoice.amount}
        yieldPercentage={invoice.yield_percentage}
        maturityDate={invoice.due_date}
        minInvestment={minInvestment}
      />

      {(invoice.status === "funded" || invoice.status === "settled") && (
        <CollateralHealthCard invoiceId={invoice.id} />
      )}
      <InsuranceCoveragePanel invoiceId={invoice.id} />

      <RecoursePanel invoiceId={invoice.id} investorPosition={investorClaim} />

      <div className="flex flex-wrap items-center justify-end">
        <SettleNowButton invoiceId={invoice.id} invoiceTitle={invoice.title} />
      </div>
      {invoice.status === "settled" && <ImpactReport report={invoice.impact_report} />}

      {(invoice.status === "funded" || invoice.status === "settled") && (
        <SettlementTimeline
          invoiceId={invoice.id}
          totalDue={invoice.amount}
          isSettled={invoice.status === "settled"}
          lateInterest={lateInterest.accrued}
        />
      )}
      {(invoice.status === "funded" || invoice.status === "settled") && (
        <InstallmentSchedule
          invoiceId={invoice.id}
          investorProportion={investorProportion(investorClaim, invoice.raised || invoice.amount)}
          lateInterestAccrued={lateInterest.accrued}
        />
      )}
      {(invoice.status === "funded" || invoice.status === "settled") && (
        <RepaymentTimeline invoiceId={invoice.id} />
      )}

      <InvoiceBenchmarkCard invoiceId={invoice.id} />

      {invoice.status === "funded" && (
        <InvoiceMaturitySection
          invoiceId={invoice.id}
          maturityDate={invoice.maturity_date}
          faceValue={invoice.amount}
          latePenaltyAccrued={invoice.late_penalty_accrued}
        />
      )}

      <RestructureProposalCard
        invoiceId={invoice.id}
        investorClaim={investorClaim}
        walletAddress={address}
      />

      {/*
        Demand signals (#422) and the maturity countdown (#423) sit directly
        under the financials: both answer "how much interest is this getting"
        and "when do I get paid", which is what the headline numbers are for.
      */}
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

      {/* Funding progress: amount raised against the cap, with the minimum
          threshold marked when the invoice has one (#462).
          A FundingFailedCard replaces the bar for invoices where the threshold
          was missed (#481). */}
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
            {/* Threshold warning badge: only visible within 24h of close (#481) */}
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

      {/* Descending-rate auction, rendered only when the backend reports one (#594). */}
      <RateAuctionPanel invoiceId={invoice.id} />

      {/* Debtor acknowledgement status (#620). */}
      <DebtorAckPanel invoiceId={invoice.id} />
      <ExposureMeter debtorId={invoice.debtor_id ?? invoice.debtor_hash} />
      {/* Invest CTA — KYC gated. */}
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
          termsVersion={invoice.terms_version}
        />
      ) : (
        <Card data-testid="invest-cta">
          <CardContent className="pt-6 space-y-4">
            {/* The NAV comparison still applies once the primary market has
                closed: funded invoices trade on the secondary market (#546). */}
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

      {/* Early exit (#593): investors in an invoice that is still raising can
          pull their commitment, with the fee previewed before confirming. */}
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

      {/* Underwriter cover (#587). Hidden for invoices with no cover pool. */}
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

      {/* Private to the investor (#777); never part of shared links. */}
      {address && <InvoiceNotes invoiceId={invoice.id} />}

      <InvoiceDiscussionThread
        invoiceId={invoice.id}
        issuerAddress={invoice.seller}
        currentUserAddress={address}
      />

      <InvoiceRatingWidget
        invoiceId={invoice.id}
        isEligible={isQualifyingInvestor}
      <InvoiceDetailPanels
        invoice={invoice}
        minInvestment={minInvestment}
        remaining={remaining}
        isOpenForInvestment={isOpenForInvestment}
        isQualifyingInvestor={isQualifyingInvestor}
        investorClaim={investorClaim}
        lateInterestAccrued={lateInterest.accrued}
        isFetching={isFetching}
        walletAddress={address}
      />
    </div>
  );
}
