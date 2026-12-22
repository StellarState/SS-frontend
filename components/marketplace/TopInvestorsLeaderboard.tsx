"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Money } from "@/components/currency";
import { truncateAddress } from "@/lib/stellar";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import type { LeaderboardInvestor } from "@/lib/api/invoiceMetrics";
import { QueryState, QueryStateEmpty, QueryStateError } from "@/components/common/QueryState";
import type { ReactNode } from "react";

export function TopInvestorsLeaderboard() {
  const { data: investors, isLoading, isError } = useLeaderboard();

  if (isLoading) {
    return (
      <Card data-testid="leaderboard-loading">
        <CardHeader>
          <CardTitle>Top Investors</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={`placeholder-${index}`} className="flex items-center justify-between py-2 border-b last:border-0">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-5 w-6" />
                  <Skeleton className="h-5 w-32" />
                </div>
                <div className="flex items-center gap-6">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-5 w-16" />
                </div>
function LeaderboardSkeleton() {
  return (
    <Card data-testid="leaderboard-loading" aria-busy="true">
      <CardHeader>
        <CardTitle>Top Investors</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={`placeholder-${index}`} className="flex items-center justify-between py-2 border-b last:border-0">
              <div className="flex items-center gap-4">
                <Skeleton className="h-5 w-6" />
                <Skeleton className="h-5 w-32" />
              </div>
              <div className="flex items-center gap-6">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-16" />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function LeaderboardShell({ children }: { children: ReactNode }) {
  return (
    <Card data-testid="leaderboard-state">
      <CardHeader>
        <CardTitle>Top Investors</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function TopInvestorsLeaderboard() {
  const query = useLeaderboard();

  // #858: loading, empty and error states come from the shared QueryState so a
  // failed request shows a retry instead of a blank gap in the marketplace.
  return (
    <QueryState
      query={query}
      loading={<LeaderboardSkeleton />}
      empty={
        <LeaderboardShell>
          <QueryStateEmpty
            title="No investors yet"
            description="Fund an open invoice in the marketplace to appear on the leaderboard."
          />
        </LeaderboardShell>
      }
      error={(props) => (
        <LeaderboardShell>
          <QueryStateError {...props} title="Couldn't load the leaderboard" />
        </LeaderboardShell>
      )}
    >
      {(investors) => <LeaderboardTable investors={investors} />}
    </QueryState>
  );
}

function LeaderboardTable({ investors }: { investors: LeaderboardInvestor[] }) {
  // Sort descending by total committed XLM and take top 5
  const topInvestors = [...investors]
    .sort((a, b) => b.total_committed - a.total_committed)
    .slice(0, 5);

  return (
    <Card data-testid="leaderboard-section">
      <CardHeader>
        <CardTitle>Top Investors</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-muted-foreground bg-muted/50 border-b">
              <tr>
                <th scope="col" className="px-4 py-3 text-center w-16">Rank</th>
                <th scope="col" className="px-4 py-3">Wallet</th>
                <th scope="col" className="px-4 py-3 text-right">Total Committed</th>
                <th scope="col" className="px-4 py-3 text-right">Invoices</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {topInvestors.map((investor, index) => {
                const walletAddr = investor.address;
                const totalCommitted = investor.total_committed;
                const invoiceCount = investor.invoice_count;
                const rank = index + 1;

                return (
                  <tr key={walletAddr || `unknown-${rank}`} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-semibold text-center">{rank}</td>
                    <td className="px-4 py-3 font-mono">{truncateAddress(walletAddr)}</td>
                    <td className="px-4 py-3 text-right font-medium"><Money xlm={totalCommitted} /></td>
                    <td className="px-4 py-3 text-right text-muted-foreground">{invoiceCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
