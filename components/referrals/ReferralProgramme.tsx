"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Download,
  Loader2,
  ShieldAlert,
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
import { ReferralTierPanel } from "@/components/referrals/ReferralTierPanel";
import { ReferralCodeCard } from "@/components/referrals/ReferralCodeCard";
import { ReferralMetricsCards } from "@/components/referrals/ReferralMetricsCards";
import { ReferralAccountsTable } from "@/components/referrals/ReferralAccountsTable";
import { REFERRAL_TIER_QUERY_KEY } from "@/hooks/useReferralTier";
import { useReferralProgramme } from "@/hooks/useReferralProgramme";
import { useWallet } from "@/context/WalletContext";
import { useTranslation } from "react-i18next";
import { useConfirm } from "@/hooks/useConfirm";
import {
  type AttributedReferral,
  generateInstitutionalReferralCsv,
  validateReferralAttribution,
} from "@/lib/referralAttribution";

export function ReferralProgramme() {
  const { address } = useWallet();
  const currentWallet = address || null;

  const {
    referralCode,
    referrals,
    metrics,
    isLoading,
    error,
    isRegenerating,
    regenerateCode,
    addReferral,
    reverseReward,
  } = useReferralProgramme(currentWallet);

  const [copied, setCopied] = useState(false);
  const [filterTab, setFilterTab] = useState<string>("all");

  // Attribution test/creation inputs
  const [newRefereeWallet, setNewRefereeWallet] = useState("");
  const [attributionError, setAttributionError] = useState<string | null>(null);
  const [attributionSuccess, setAttributionSuccess] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { t } = useTranslation();

  const referralLink = useMemo(() => {
    const base =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://stellarsettle.app";
    return `${base}/signup?ref=${referralCode}`;
  }, [referralCode]);

  // Invalidate referral tier when paid rewards change
  const previousPaid = useRef(metrics.paidRewardsTotal);
  useEffect(() => {
    if (previousPaid.current === metrics.paidRewardsTotal) return;
    previousPaid.current = metrics.paidRewardsTotal;
    void queryClient.invalidateQueries({ queryKey: REFERRAL_TIER_QUERY_KEY });
  }, [queryClient, metrics.paidRewardsTotal]);

  const copyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(referralLink);
      } else {
        const el = document.getElementById("referral-link-input") as HTMLInputElement | null;
        el?.select();
        if (typeof document.execCommand === "function") {
          document.execCommand("copy");
        }
      }
    } catch {
      const el = document.getElementById("referral-link-input") as HTMLInputElement | null;
      el?.select();
      if (typeof document.execCommand === "function") {
        document.execCommand("copy");
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerateCode = async () => {
    const confirmed = await confirm({
      title: t("confirm.regenerateCodeTitle"),
      description: t("confirm.regenerateCodeDescription"),
      confirmLabel: t("confirm.regenerateCodeConfirm"),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await regenerateCode();
    } catch {
      // error surfaced via hook state
    }
  };

  const handleExportCsv = () => {
    const csvContent = generateInstitutionalReferralCsv(referrals);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `institutional_referrals_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAttributionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttributionError(null);
    setAttributionSuccess(null);

    const validation = validateReferralAttribution(
      currentWallet ?? "",
      newRefereeWallet,
      referrals,
    );

    if (!validation.valid) {
      setAttributionError(validation.error ?? "Failed to attribute referral.");
      return;
    }

    const newReferral: AttributedReferral = {
      id: `ref-${Date.now()}`,
      referralCode,
      referrerWallet: currentWallet ?? "",
      refereeWallet: newRefereeWallet.trim(),
      refereeName: `Investor ${newRefereeWallet.slice(0, 6)}...`,
      stage: "qualified",
      rewardState: "pending",
      investedAmount: 0,
      reward: 0,
      attributedAt: new Date().toISOString(),
      qualifiedAt: new Date().toISOString(),
    };

    addReferral(newReferral);
    setNewRefereeWallet("");
    setAttributionSuccess("Referral successfully attributed and validated.");
  };

  const handleReverseReward = (id: string, reason: string) => {
    reverseReward(id, reason);
  };

  const filteredReferrals = useMemo(() => {
    if (filterTab === "all") return referrals;
    if (filterTab === "qualified") return referrals.filter((r) => r.stage === "qualified");
    if (filterTab === "funded") return referrals.filter((r) => r.stage === "funded");
    if (filterTab === "retained") return referrals.filter((r) => r.stage === "retained");
    if (filterTab === "reversed") return referrals.filter((r) => r.rewardState === "reversed");
    return referrals;
  }, [filterTab, referrals]);

  return (
    <div className="space-y-6" data-testid="referral-dashboard">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Referral Program Attribution Dashboard</h1>
          <p className="text-muted-foreground text-sm">
            Monitor verified referral attributions, track account qualification stages, and export institutional compliance reports.
          </p>
        </div>
        <Button
          onClick={handleExportCsv}
          variant="outline"
          className="gap-2 shrink-0"
          data-testid="export-institutional-csv-btn"
        >
          <Download className="h-4 w-4" /> Export Institutional CSV
        </Button>
      </div>

      {isLoading && (
        <div
          className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground"
          data-testid="referral-loading-state"
        >
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading referral code and attributed accounts…
        </div>
      )}

      {error && (
        <div
          className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          data-testid="referral-error-state"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <ReferralMetricsCards metrics={metrics} />

      {/* Tier progress component */}
      <ReferralTierPanel />

      <ReferralCodeCard
        referralCode={referralCode}
        referralLink={referralLink}
        copied={copied}
        isRegenerating={isRegenerating}
        onCopyLink={copyLink}
        onRegenerateCode={handleRegenerateCode}
      />

      {/* Attribution & Fraud Prevention Form */}
      <Card data-testid="attribution-validator-card">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-primary" /> Attribute &amp; Verify Referee Account
          </CardTitle>
          <CardDescription>
            Register referee wallet under your code. Self-referrals and duplicate accounts are strictly blocked.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleAttributionSubmit} className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="text"
              placeholder="Referee Stellar Wallet Address (G...)"
              value={newRefereeWallet}
              onChange={(e) => setNewRefereeWallet(e.target.value)}
              data-testid="referee-wallet-input"
              className="flex-1"
            />
            <Button type="submit" data-testid="attribute-referee-btn">
              Attribute Referral
            </Button>
          </form>

          {attributionError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" data-testid="attribution-error" role="alert">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{attributionError}</span>
            </div>
          )}

          {attributionSuccess && (
            <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-100" data-testid="attribution-success">
              <Check className="h-4 w-4 shrink-0" />
              <span>{attributionSuccess}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <ReferralAccountsTable
        referrals={referrals}
        filteredReferrals={filteredReferrals}
        filterTab={filterTab}
        onFilterTabChange={setFilterTab}
        onReverseReward={handleReverseReward}
        isLoading={isLoading}
      />

      {/* Institutional Terms */}
      <Card>
        <CardHeader>
          <CardTitle>Institutional Compliance &amp; Attribution Rules</CardTitle>
          <CardDescription>Fraud protection, self-referral rejection, and settlement policies.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              <strong>Attribution Boundaries:</strong> Accounts are attributed strictly on first touch and qualified upon KYC approval.
            </li>
            <li>
              <strong>Anti-Fraud Protection:</strong> Self-referrals and accounts within the same ownership cluster are immediately rejected.
            </li>
            <li>
              <strong>Reversals &amp; Clawbacks:</strong> In the event of chargebacks, suspicious activity, or rapid capital withdrawal before retention periods, rewards transition to <em>reversed</em> status and are reconciled against ledger balances.
            </li>
            <li>
              <strong>Institutional CSV Exports:</strong> Sanitized audit files exclude private personal information (emails, doc IDs) for institutional compliance.
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
