"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AttributedReferral } from "@/lib/referralAttribution";

const REWARD_CURRENCY = "XLM";

interface ReferralAccountsTableProps {
  referrals: AttributedReferral[];
  filteredReferrals: AttributedReferral[];
  filterTab: string;
  onFilterTabChange: (tab: string) => void;
  onReverseReward: (id: string, reason: string) => void;
  isLoading: boolean;
}

export function ReferralAccountsTable({
  referrals,
  filteredReferrals,
  filterTab,
  onFilterTabChange,
  onReverseReward,
  isLoading,
}: ReferralAccountsTableProps) {
  return (
    <Card data-testid="attributed-referrals-card">
      <CardHeader>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Attributed Referral Accounts</CardTitle>
            <CardDescription>
              Audited list of referee accounts, qualification stages, and reward states.
            </CardDescription>
          </div>
          <Tabs value={filterTab} onValueChange={onFilterTabChange}>
            <TabsList aria-label="Filter accounts by stage" data-testid="referral-stage-tabs">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="qualified">Qualified</TabsTrigger>
              <TabsTrigger value="funded">Funded</TabsTrigger>
              <TabsTrigger value="retained">Retained</TabsTrigger>
              <TabsTrigger value="reversed">Reversed</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>
      <CardContent>
        <Table aria-label="Attributed referral accounts" data-testid="attributed-referrals-table">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Referee Account</TableHead>
              <TableHead scope="col">Attribution Date</TableHead>
              <TableHead scope="col">Account Stage</TableHead>
              <TableHead scope="col">Reward State</TableHead>
              <TableHead scope="col" className="text-right">Volume</TableHead>
              <TableHead scope="col" className="text-right">Reward</TableHead>
              <TableHead scope="col" className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredReferrals.map((r) => (
              <TableRow key={r.id} data-testid={`referral-row-${r.id}`}>
                <TableCell>
                  <div className="font-medium">{r.refereeName}</div>
                  <div className="font-mono text-xs text-muted-foreground truncate max-w-[180px]">
                    {r.refereeWallet}
                  </div>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  <time dateTime={r.attributedAt}>
                    {new Date(r.attributedAt).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </time>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={r.stage === "retained" ? "default" : r.stage === "funded" ? "secondary" : "outline"}
                    className="capitalize"
                    data-testid={`stage-badge-${r.id}`}
                  >
                    {r.stage}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={r.rewardState === "paid" ? "default" : r.rewardState === "reversed" ? "destructive" : "secondary"}
                    className="capitalize"
                    data-testid={`reward-state-badge-${r.id}`}
                  >
                    {r.rewardState}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {r.investedAmount.toLocaleString()} XLM
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {r.rewardState === "reversed" ? (
                    <span className="text-destructive line-through">0 XLM</span>
                  ) : r.reward > 0 ? (
                    `+${r.reward} ${REWARD_CURRENCY}`
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {r.rewardState !== "reversed" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs text-destructive hover:bg-destructive/10 h-7"
                      onClick={() => onReverseReward(r.id, "Administrative clawback")}
                      data-testid={`reverse-reward-btn-${r.id}`}
                    >
                      Reverse
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground italic" title={r.reversalReason}>
                      Reversed
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!isLoading && filteredReferrals.length === 0 && (
          <div
            className="py-8 text-center text-sm text-muted-foreground"
            data-testid="referral-empty-state"
          >
            {referrals.length === 0
              ? "No attributed referrals yet. Share your code to start earning rewards."
              : "No referrals match this filter."}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
