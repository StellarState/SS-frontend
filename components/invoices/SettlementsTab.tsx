"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOptionalAuth } from "@/context/AuthContext";
import {
  useSettlements,
  useClaimSettlement,
  useBatchClaimSettlement,
  useDelegatedSettlements,
  useDelegatedClaimSettlement,
  useBatchDelegatedClaimSettlement,
} from "@/hooks/useSettlements";
import { useCurrency } from "@/hooks/useCurrency";
import { ClaimableSettlementCard, ClaimedHistoryCard } from "./SettlementClaimCard";
import { SettlementHistory } from "./SettlementHistory";
import { buildDelegatedClaimInput, getClaimEligibility } from "@/lib/settlementClaims";

export function SettlementsTab() {
  const [queue, setQueue] = useState<"investor" | "operator">("investor");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const auth = useOptionalAuth();
  const investorSettlements = useSettlements();
  const delegatedSettlements = useDelegatedSettlements(queue === "operator");
  const claimMutation = useClaimSettlement();
  const batchClaimMutation = useBatchClaimSettlement();
  const delegatedClaimMutation = useDelegatedClaimSettlement();
  const delegatedBatchClaimMutation = useBatchDelegatedClaimSettlement();
  const { format } = useCurrency();
  const activeQuery = queue === "investor" ? investorSettlements : delegatedSettlements;
  const data = activeQuery.data;
  const isLoading = activeQuery.isLoading;
  const isError = activeQuery.isError;
  const claimable = data?.claimable ?? [];
  const eligible = useMemo(
    () => claimable.filter((settlement) =>
      getClaimEligibility(settlement).eligible &&
      (queue === "investor" || Boolean(settlement.investor_address)),
    ),
    [claimable, queue],
  );
  const claimableIds = new Set(eligible.map((settlement) => settlement.invoice_id));
  const selectedEligible = selectedIds.filter((id) => claimableIds.has(id));
  const totalClaimable = eligible.reduce((total, settlement) => total + settlement.return_amount, 0);
  const isClaiming = queue === "investor"
    ? claimMutation.isPending || batchClaimMutation.isPending
    : delegatedClaimMutation.isPending || delegatedBatchClaimMutation.isPending;

  const claimOne = (invoiceId: string) => {
    if (isClaiming) return;
    if (queue === "investor") {
      claimMutation.mutate(invoiceId);
      return;
    }
    const settlement = claimable.find((item) => item.invoice_id === invoiceId);
    const delegatedInput = buildDelegatedClaimInput(invoiceId, settlement?.investor_address);
    if (delegatedInput) {
      delegatedClaimMutation.mutate({
        invoiceId: delegatedInput.invoice_id,
        investorAddress: delegatedInput.investor_address,
      });
    }
  };

  const claimBatch = () => {
    if (isClaiming) return;
    const targetIds = selectedEligible.length > 0 ? selectedEligible : eligible.map((item) => item.invoice_id);
    if (queue === "investor") {
      batchClaimMutation.mutate(targetIds);
    } else {
      delegatedBatchClaimMutation.mutate(
        eligible
          .filter((item) => targetIds.includes(item.invoice_id))
          .map((item) => buildDelegatedClaimInput(item.invoice_id, item.investor_address))
          .filter((item): item is NonNullable<typeof item> => item !== null),
      );
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4" data-testid="settlements-loading">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  const claimedHistory = data?.claimed_history ?? [];

  return (
    <div className="space-y-6" data-testid="settlements-tab">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border p-1" role="group" aria-label="Settlement claim queue">
          <Button
            type="button"
            size="sm"
            variant={queue === "investor" ? "default" : "ghost"}
            aria-pressed={queue === "investor"}
            onClick={() => { setQueue("investor"); setSelectedIds([]); }}
            data-testid="investor-claims-mode"
          >
            My claims
          </Button>
          <Button
            type="button"
            size="sm"
            variant={queue === "operator" ? "default" : "ghost"}
            aria-pressed={queue === "operator"}
            disabled={!auth?.address || !auth.jwt}
            title={!auth?.address || !auth.jwt ? "Authenticate with an operator wallet to view delegated claims" : undefined}
            onClick={() => { setQueue("operator"); setSelectedIds([]); }}
            data-testid="operator-claims-mode"
          >
            Delegated claims
          </Button>
        </div>
        {queue === "operator" && auth?.address && (
          <p className="text-xs text-muted-foreground" data-testid="operator-claim-actor">
            Acting as <span className="font-mono">{auth.address}</span>
          </p>
        )}
      </div>

      {queue === "investor" && <SettlementHistory />}
      {queue === "operator" && (
        <p className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
          The settlement service must verify active delegation for every claim and record the operator and result in its audit history.
        </p>
      )}
      {isError && (
        <p className="text-sm text-destructive" role="alert" data-testid="settlements-error">
          {queue === "operator" ? "Could not load delegated claims. Confirm your operator authorization and try again." : "Could not load settlements."}
        </p>
      )}

      {/* Claimable Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold">{queue === "operator" ? "Delegated settlement queue" : "Claimable Settlements"}</h3>
            <p className="text-sm text-muted-foreground">
              {eligible.length} invoice{eligible.length !== 1 ? "s" : ""} ready to claim
              {totalClaimable > 0 && ` — ${format(totalClaimable)} total`}
            </p>
          </div>
          {eligible.length > 1 && (
            <Button
              onClick={claimBatch}
              disabled={isClaiming}
              aria-busy={isClaiming}
              data-testid="batch-claim-btn"
            >
              {isClaiming ? "Claiming..." : selectedEligible.length > 0 ? `Claim selected (${selectedEligible.length})` : "Claim all eligible"}
            </Button>
          )}
        </div>

        {queue === "operator" && !auth?.address ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Authenticate with your operator wallet to load delegated claims.</p>
        ) : claimable.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No settlements available to claim yet.
          </p>
        ) : (
          <div className="space-y-3">
            {claimable.map((s) => (
              <ClaimableSettlementCard
                key={s.invoice_id}
                settlement={s}
                onClaim={claimOne}
                isClaiming={isClaiming}
                operatorClaim={queue === "operator"}
                isSelected={selectedEligible.includes(s.invoice_id)}
                onSelect={(selected) => setSelectedIds((prev) => selected
                  ? [...new Set([...prev, s.invoice_id])]
                  : prev.filter((id) => id !== s.invoice_id))}
              />
            ))}
          </div>
        )}
      </div>

      {/* Claimed History Section */}
      {claimedHistory.length > 0 && (
        <div>
          <h3 className="text-lg font-semibold mb-4">{queue === "operator" ? "Delegated claim audit history" : "Claimed History"}</h3>
          <div className="space-y-3">
            {claimedHistory.map((entry) => (
              <ClaimedHistoryCard key={entry.invoice_id} entry={entry} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
