"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Share2,
  Twitter,
  Users,
  TrendingUp,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useWallet } from "@/context/WalletContext";
import {
  buildReferralLink,
  fetchWaitlistStatus,
  joinWaitlist,
  type WaitlistStatus,
} from "@/lib/api/waitlist";

interface WaitlistPageProps {
  /** Injectable for tests; defaults hit the real waitlist API (#818). */
  loadStatus?: (address: string) => Promise<WaitlistStatus | null>;
  onJoin?: (address: string) => Promise<WaitlistStatus>;
}

export function WaitlistPage({
  loadStatus = fetchWaitlistStatus,
  onJoin = (address) => joinWaitlist(address),
}: WaitlistPageProps = {}) {
  const { address } = useWallet();
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<WaitlistStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);
    setError(null);
    try {
      setStatus(await loadStatus(address));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load waitlist status");
    } finally {
      setIsLoading(false);
      setHasLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!address) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader>
            <CardTitle>Connect Wallet</CardTitle>
            <CardDescription>
              Please connect your wallet to view your waitlist position
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (isLoading && !hasLoaded) {
    return (
      <main className="container mx-auto px-4 py-8" data-testid="waitlist-loading">
        <p className="text-sm text-muted-foreground">Loading your waitlist status…</p>
      </main>
    );
  }

  if (error && !status) {
    return (
      <main className="container mx-auto px-4 py-8">
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle>Could not load waitlist status</CardTitle>
            <CardDescription data-testid="waitlist-error">{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" onClick={() => void refresh()} data-testid="waitlist-retry">
              Try again
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!status) {
    return (
      <main className="container mx-auto px-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Join the Waitlist</CardTitle>
            <CardDescription>
              This wallet is not on the waitlist yet. Join to get your queue
              position and referral link from the server.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {error && (
              <p className="text-sm text-destructive" data-testid="waitlist-error">
                {error}
              </p>
            )}
            <Button
              type="button"
              disabled={isJoining}
              data-testid="waitlist-join"
              onClick={async () => {
                setIsJoining(true);
                setError(null);
                try {
                  setStatus(await onJoin(address));
                  await refresh();
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : "Failed to join the waitlist",
                  );
                } finally {
                  setIsJoining(false);
                }
              }}
            >
              {isJoining ? "Joining…" : "Join Waitlist"}
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const waitlistData = {
    ...status,
    referralLink: buildReferralLink(status.referralCode),
    boostAmount: status.referralsToNextTier,
  };
  const progressPercentage =
    waitlistData.referralCount + waitlistData.boostAmount > 0
      ? (waitlistData.referralCount /
          (waitlistData.referralCount + waitlistData.boostAmount)) *
        100
      : 0;
  const daysUntilAccess = waitlistData.estimatedAccessDate
    ? Math.max(
        0,
        Math.ceil(
          (new Date(waitlistData.estimatedAccessDate).getTime() - Date.now()) /
            (1000 * 60 * 60 * 24),
        ),
      )
    : 0;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(waitlistData.referralLink);
    } catch {
      const el = document.getElementById("waitlist-referral-input") as HTMLInputElement | null;
      el?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareOnTwitter = () => {
    const text = `I'm on the @StellarSettle waitlist! Join me and help me move up the queue. ${waitlistData.referralLink}`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
      "_blank",
      "width=550,height=420"
    );
  };

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Waitlist Status</h1>
        <p className="text-muted-foreground mt-1">
          Your position in the queue and referral progress
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          disabled={isLoading}
          onClick={() => void refresh()}
          data-testid="waitlist-refresh"
        >
          {isLoading ? "Refreshing…" : "Refresh status"}
        </Button>
        {error && (
          <p className="text-sm text-destructive mt-2" data-testid="waitlist-error">
            {error}
          </p>
        )}
      </div>

      {/* Queue Position Card */}
      <div className="grid gap-6 md:grid-cols-2 mb-6">
        <Card className="md:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="size-5" aria-hidden="true" />
              Queue Position
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-4xl font-bold text-blue-600">
                {waitlistData.queuePosition}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                of {waitlistData.totalQueue} total
              </p>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{
                  width: `${((waitlistData.totalQueue - waitlistData.queuePosition) / waitlistData.totalQueue) * 100}%`,
                }}
                role="progressbar"
                aria-valuenow={waitlistData.queuePosition}
                aria-valuemin={1}
                aria-valuemax={waitlistData.totalQueue}
              />
            </div>
          </CardContent>
        </Card>

        {/* Estimated Access Card */}
        <Card className="md:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Calendar className="size-5" aria-hidden="true" />
              Estimated Access
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-4xl font-bold text-green-600">
                {daysUntilAccess}d
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                {new Date(waitlistData.estimatedAccessDate).toLocaleDateString(
                  undefined,
                  { year: "numeric", month: "short", day: "numeric" }
                )}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Estimated time based on current queue position. Referrals can accelerate this.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Referral Link Card */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Share2 className="size-5" aria-hidden="true" />
            Share Your Referral Link
          </CardTitle>
          <CardDescription>
            Invite friends to move up the queue. Each successful referral moves
            you {waitlistData.boostAmount} position{waitlistData.boostAmount !== 1 ? "s" : ""} higher.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="waitlist-referral-input">Your referral link</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="waitlist-referral-input"
                type="text"
                value={waitlistData.referralLink}
                readOnly
                onFocus={(e) => e.target.select()}
                className="font-mono text-sm"
              />
              <Button
                type="button"
                onClick={copyLink}
                aria-live="polite"
                className="sm:w-auto"
              >
                {copied ? (
                  <>
                    <Check className="size-4 mr-2" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-4 mr-2" aria-hidden="true" />
                    Copy
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Share Buttons */}
          <div className="pt-2">
            <p className="text-sm font-medium mb-3">Share on</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={shareOnTwitter}
              >
                <Twitter className="size-4 mr-2" aria-hidden="true" />
                Twitter/X
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const href = `mailto:?subject=${encodeURIComponent(
                    "Join me on StellarSettle Waitlist"
                  )}&body=${encodeURIComponent(
                    `I'm on the StellarSettle waitlist! Join me to help me move up the queue.\n\n${waitlistData.referralLink}`
                  )}`;
                  window.location.href = href;
                }}
              >
                <Users className="size-4 mr-2" aria-hidden="true" />
                Email
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Referral Progress Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-5" aria-hidden="true" />
            Referral Progress
          </CardTitle>
          <CardDescription>
            How many more referrals you need to move up one queue tier
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm font-medium">
                {waitlistData.referralCount} of{" "}
                {waitlistData.referralCount + waitlistData.boostAmount} referrals
              </span>
              <Badge variant="secondary">
                {waitlistData.boostAmount} more needed
              </Badge>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-green-500 h-3 rounded-full transition-all duration-300"
                style={{ width: `${progressPercentage}%` }}
                role="progressbar"
                aria-valuenow={waitlistData.referralCount}
                aria-valuemin={0}
                aria-valuemax={waitlistData.referralCount + waitlistData.boostAmount}
              />
            </div>
          </div>

          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <p className="text-sm text-green-900">
              <strong>Each successful referral:</strong> Moves you{" "}
              {waitlistData.boostAmount} position{waitlistData.boostAmount !== 1 ? "s" : ""} higher in the queue
            </p>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
