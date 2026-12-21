"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWallet } from "@/context/WalletContext";
import { stellarAddressError } from "@/lib/stellarAddress";
import {
  activateRecoveryAddress,
  beginRecoveryAddressCooldown,
  getRecoveryCooldown,
  getRecoveryReadiness,
  RECOVERY_COOLDOWN_HOURS,
  type WalletRecoverySettings,
} from "@/lib/walletRecovery";
import { getRawStorageItem, setRawStorageItem } from "@/lib/storage";

const STORAGE_KEY = "ss_wallet_recovery_draft";
const EMPTY_SETTINGS: WalletRecoverySettings = {
  secondaryWallet: null,
  recoveryAddress: null,
  pendingRecoveryAddress: null,
  cooldownStartedAt: null,
};

function formatRemaining(milliseconds: number): string {
  const hours = Math.ceil(milliseconds / (60 * 60 * 1000));
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return days > 0 ? `${days}d ${remainingHours}h remaining` : `${remainingHours}h remaining`;
}

export function WalletRecoveryChecklist() {
  const { address: primaryAddress } = useWallet();
  const [settings, setSettings] = useState<WalletRecoverySettings>(EMPTY_SETTINGS);
  const [secondaryInput, setSecondaryInput] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = getRawStorageItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<WalletRecoverySettings>;
        const restored: WalletRecoverySettings = {
          secondaryWallet: typeof parsed.secondaryWallet === "string" ? parsed.secondaryWallet : null,
          recoveryAddress: typeof parsed.recoveryAddress === "string" ? parsed.recoveryAddress : null,
          pendingRecoveryAddress: typeof parsed.pendingRecoveryAddress === "string" ? parsed.pendingRecoveryAddress : null,
          cooldownStartedAt: typeof parsed.cooldownStartedAt === "string" ? parsed.cooldownStartedAt : null,
        };
        setSettings(restored);
        setSecondaryInput(restored.secondaryWallet ?? "");
        setRecoveryInput(restored.pendingRecoveryAddress ?? restored.recoveryAddress ?? "");
      }
    } catch {
      setError("Saved recovery checklist data could not be read.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const readiness = getRecoveryReadiness(settings);
  const cooldown = getRecoveryCooldown(settings, now);

  const saveSettings = (next: WalletRecoverySettings) => {
    setSettings(next);
    setRawStorageItem(STORAGE_KEY, JSON.stringify(next));
  };

  const saveSecondaryWallet = () => {
    const candidate = secondaryInput.trim();
    const addressError = stellarAddressError(candidate);
    if (addressError) {
      setError(addressError);
      return;
    }
    if (candidate === primaryAddress) {
      setError("The secondary wallet must differ from the connected wallet.");
      return;
    }
    saveSettings({ ...settings, secondaryWallet: candidate });
    setError(null);
    setNotice("Secondary wallet saved to this browser checklist.");
  };

  const requestRecoveryChange = () => {
    const candidate = recoveryInput.trim();
    const addressError = stellarAddressError(candidate);
    if (addressError) {
      setError(addressError);
      return;
    }
    if (candidate === primaryAddress || candidate === settings.secondaryWallet) {
      setError("Choose a recovery address different from the primary and secondary wallets.");
      return;
    }
    if (settings.pendingRecoveryAddress && !cooldown.isReady) {
      setError("A recovery address change is already in its cooldown period.");
      return;
    }
    saveSettings(beginRecoveryAddressCooldown(settings, candidate, now));
    setError(null);
    setNotice(`Recovery address change requested. The ${RECOVERY_COOLDOWN_HOURS}-hour cooldown has started.`);
  };

  const activateRecovery = () => {
    try {
      saveSettings(activateRecoveryAddress(settings, now));
      setError(null);
      setNotice("Recovery address updated in this browser checklist.");
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : "Recovery address is not ready.");
    }
  };

  return (
    <div className="space-y-6" data-testid="wallet-recovery-checklist">
      <div>
        <h1 className="text-2xl font-semibold">Wallet recovery readiness</h1>
        <p className="mt-1 text-sm text-muted-foreground">Review backup controls and pending recovery-address changes.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base">Readiness score</CardTitle>
            <span className="font-mono text-lg font-semibold" data-testid="recovery-readiness-score">{readiness.score}%</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            role="progressbar"
            aria-label="Wallet recovery readiness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={readiness.score}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-primary transition-[width]" style={{ width: `${readiness.score}%` }} />
          </div>
          <ul className="divide-y text-sm">
            <li className="flex justify-between gap-4 py-2"><span>Secondary wallet address recorded</span><span>{readiness.secondaryWalletConfigured ? "Recorded" : "Not recorded"}</span></li>
            <li className="flex justify-between gap-4 py-2"><span>Recovery address</span><span>{readiness.recoveryAddressConfigured ? "Configured" : "Not configured"}</span></li>
          </ul>
        </CardContent>
      </Card>

      <section className="space-y-4" aria-label="Recovery controls">
        <div className="space-y-2">
          <Label htmlFor="secondary-wallet-address">Secondary wallet address</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="secondary-wallet-address"
              value={secondaryInput}
              onChange={(event) => setSecondaryInput(event.target.value)}
              placeholder="G..."
              autoComplete="off"
              spellCheck={false}
              aria-describedby="secondary-wallet-note"
              data-testid="secondary-wallet-input"
            />
            <Button type="button" variant="outline" onClick={saveSecondaryWallet} disabled={!loaded}>Save</Button>
          </div>
          <p id="secondary-wallet-note" className="text-xs text-muted-foreground">Only a public Stellar address is stored in this browser.</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="recovery-address">Recovery address</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="recovery-address"
              value={recoveryInput}
              onChange={(event) => setRecoveryInput(event.target.value)}
              placeholder="G..."
              autoComplete="off"
              spellCheck={false}
              data-testid="recovery-address-input"
            />
            <Button type="button" variant="outline" onClick={requestRecoveryChange} disabled={!loaded}>Start cooldown</Button>
          </div>
          {settings.recoveryAddress && (
            <p className="break-all text-xs text-muted-foreground">Active checklist address: <span className="font-mono">{settings.recoveryAddress}</span></p>
          )}
        </div>
      </section>

      {settings.pendingRecoveryAddress && (
        <div className="rounded-md border p-4" data-testid="recovery-cooldown-status" role="status">
          <p className="font-medium">Recovery-address change pending</p>
          <p className="mt-1 break-all text-xs text-muted-foreground">New address: <span className="font-mono">{settings.pendingRecoveryAddress}</span></p>
          <p className="mt-2 text-sm">{cooldown.isReady ? "Cooldown complete" : formatRemaining(cooldown.remainingMs)}</p>
          <Button type="button" className="mt-3" onClick={activateRecovery} disabled={!cooldown.isReady} data-testid="activate-recovery-address">
            Activate address
          </Button>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-destructive" data-testid="recovery-error">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground" data-testid="recovery-notice">{notice}</p>}
      <p className="border-t pt-4 text-xs text-muted-foreground">
        This checklist is a local draft and does not change wallet or contract permissions. Account-level recovery controls require backend and wallet integration.
      </p>
    </div>
  );
}
