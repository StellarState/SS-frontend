"use client";

import {
  BadgeCheck,
  Users,
  UserCheck,
  Wallet,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ReferralDashboardMetrics } from "@/lib/referralAttribution";

const REWARD_CURRENCY = "XLM";

interface ReferralMetricsCardsProps {
  metrics: ReferralDashboardMetrics;
}

export function ReferralMetricsCards({ metrics }: ReferralMetricsCardsProps) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="referral-account-stages">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Qualified Accounts</CardDescription>
            <CardTitle className="text-2xl font-bold flex items-center justify-between" data-testid="qualified-count">
              {metrics.qualifiedCount}
              <UserCheck className="h-5 w-5 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Passed KYC and attribution criteria
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Funded Accounts</CardDescription>
            <CardTitle className="text-2xl font-bold flex items-center justify-between" data-testid="funded-count">
              {metrics.fundedCount}
              <Wallet className="h-5 w-5 text-emerald-600" />
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Completed initial investment
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Retained Accounts</CardDescription>
            <CardTitle className="text-2xl font-bold flex items-center justify-between" data-testid="retained-count">
              {metrics.retainedCount}
              <Users className="h-5 w-5 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Active position held > 30 days
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Attributed</CardDescription>
            <CardTitle className="text-2xl font-bold flex items-center justify-between" data-testid="total-referrals-count">
              {metrics.totalCount}
              <BadgeCheck className="h-5 w-5 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total unique referee accounts
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3" data-testid="rewards-attribution-states">
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20">
          <CardHeader className="pb-2">
            <CardDescription className="text-amber-800 dark:text-amber-300">Pending Rewards</CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-900 dark:text-amber-100" data-testid="pending-rewards-total">
              {metrics.pendingRewardsTotal} {REWARD_CURRENCY}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-amber-700 dark:text-amber-300">
            Awaiting retention threshold clearing
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20">
          <CardHeader className="pb-2">
            <CardDescription className="text-emerald-800 dark:text-emerald-300">Paid Rewards</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-900 dark:text-emerald-100" data-testid="paid-rewards-total">
              {metrics.paidRewardsTotal} {REWARD_CURRENCY}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-emerald-700 dark:text-emerald-300">
            Disbursed to connected wallet
          </CardContent>
        </Card>

        <Card className="border-rose-200 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/20">
          <CardHeader className="pb-2">
            <CardDescription className="text-rose-800 dark:text-rose-300">Reversed Rewards</CardDescription>
            <CardTitle className="text-2xl font-bold text-rose-900 dark:text-rose-100" data-testid="reversed-rewards-total">
              {metrics.reversedRewardsTotal} {REWARD_CURRENCY}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-rose-700 dark:text-rose-300">
            Clawed back by fraud or audit policy
          </CardContent>
        </Card>
      </div>
    </>
  );
}
