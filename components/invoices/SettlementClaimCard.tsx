"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FeeBreakdown } from "@/components/fees/FeeBreakdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TxHash } from "@/components/ui/tx-hash";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/hooks/useCurrency";
import type { ClaimableSettlement, ClaimedHistory } from "@/hooks/useSettlements";
import { PayoutWaterfall } from "@/components/invoices/PayoutWaterfall";
import { estimateClaimFee, estimateClaimPayout, getClaimEligibility } from "@/lib/settlementClaims";
import { Checkbox } from "@/components/ui/checkbox";

interface ClaimableCardProps {
  settlement: ClaimableSettlement;
  onClaim: (invoiceId: string) => void;
  isClaiming: boolean;
  operatorClaim?: boolean;
  isSelected?: boolean;
  onSelect?: (selected: boolean) => void;
}

export function ClaimableSettlementCard({
  settlement,
  onClaim,
  isClaiming,
  operatorClaim = false,
  isSelected = false,
  onSelect,
}: ClaimableCardProps) {
  const { format } = useCurrency();
  const claimCheck = getClaimEligibility(settlement);
  const eligibility = operatorClaim && !settlement.investor_address
    ? { eligible: false, reason: "The delegated queue did not include an investor address." }
    : claimCheck;
  const feeEstimate = estimateClaimFee(settlement);
  const payoutEstimate = estimateClaimPayout(settlement);
  // #654: do not offer to claim when fees and reserve exceed the XLM balance.
  const [feeBlocked, setFeeBlocked] = useState(false);

  return (
    <Card data-testid={`claimable-${settlement.invoice_id}`}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {onSelect && (
              <Checkbox
                aria-label={`Select ${settlement.invoice_title} for bulk claim`}
                checked={isSelected}
                onChange={(event) => onSelect(event.target.checked)}
                disabled={!eligibility.eligible}
                className="h-4 w-4 shrink-0 accent-primary"
                data-testid={`claim-select-${settlement.invoice_id}`}
              />
            )}
            <CardTitle className="truncate text-sm font-semibold">{settlement.invoice_title}</CardTitle>
          </div>
          <Badge variant={eligibility.eligible ? "default" : "destructive"}>
            {eligibility.eligible ? "Eligible" : "Ineligible"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Invested</span>
            <p className="font-medium">{format(settlement.invested_amount)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Return</span>
            <p className="font-medium text-emerald-500">{format(settlement.return_amount)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Net Profit</span>
            <p className="font-medium text-emerald-500">+{format(settlement.net_profit)}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Settled {new Date(settlement.settled_at).toLocaleDateString()}
        </p>
        {operatorClaim && (
          <p className="mt-1 break-all text-xs text-muted-foreground">
            Investor: <span className="font-mono">{settlement.investor_address || "Missing investor identity"}</span>
          </p>
        )}
        {!eligibility.eligible && eligibility.reason && (
          <p className="mt-2 text-xs text-destructive" role="status">{eligibility.reason}</p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-3 border-y py-3 text-sm" data-testid={`claim-estimate-${settlement.invoice_id}`}>
          <div>
            <span className="text-muted-foreground">Settlement fees</span>
            <p className="font-medium">{feeEstimate === null ? "Pending quote" : format(feeEstimate)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Estimated payout</span>
            <p className="font-medium">{format(payoutEstimate)}</p>
            {feeEstimate === null && <span className="text-xs text-muted-foreground">Before claim fees</span>}
          </div>
        </div>
        <div className="mt-3">
          <FeeBreakdown
            amount={settlement.return_amount}
            onInsufficientBalance={setFeeBlocked}
          />
        </div>
        <div className="mt-4 border-t pt-4">
          <h4 className="mb-2 text-sm font-medium">Payout allocation</h4>
          <PayoutWaterfall invoiceId={settlement.invoice_id} />
        </div>
        <Button
          size="sm"
          className="mt-3"
          onClick={() => onClaim(settlement.invoice_id)}
          disabled={isClaiming || feeBlocked || !eligibility.eligible}
          aria-busy={isClaiming}
          data-testid="claim-btn"
        >
          {isClaiming ? "Claiming..." : "Claim Funds"}
        </Button>
      </CardContent>
    </Card>
  );
}

interface ClaimedHistoryCardProps {
  entry: ClaimedHistory;
}

export function ClaimedHistoryCard({ entry }: ClaimedHistoryCardProps) {
  const { format } = useCurrency();

  return (
    <Card data-testid={`claimed-${entry.invoice_id}`}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold">{entry.invoice_title}</CardTitle>
          <Badge variant="secondary">Claimed</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Invested</span>
            <p className="font-medium">{format(entry.invested_amount)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Claimed</span>
            <p className="font-medium">{format(entry.claimed_amount)}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Date</span>
            <p className="font-medium">{new Date(entry.claimed_at).toLocaleDateString()}</p>
          </div>
        </div>
        {entry.tx_hash && (
          <div className="mt-2 flex items-center gap-1 text-xs">
            <span className="text-muted-foreground">View transaction:</span>
            <TxHash hash={entry.tx_hash} className="text-xs" testId="tx-link" />
          </div>
        )}
        {(entry.claimed_by || entry.operator_address) && (
          <p className="mt-2 text-xs text-muted-foreground" data-testid={`claim-audit-${entry.invoice_id}`}>
            Claimed by operator <span className="font-mono">{entry.claimed_by ?? entry.operator_address}</span>
            {entry.claim_result && <span> · Result: {entry.claim_result}</span>}
          </p>
        )}
        {entry.investor_address && (
          <p className="mt-1 break-all text-xs text-muted-foreground">
            Investor: <span className="font-mono">{entry.investor_address}</span>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
