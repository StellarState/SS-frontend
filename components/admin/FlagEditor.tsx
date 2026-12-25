"use client";

import { useState, useEffect, useMemo } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { stellarAddressError } from "@/lib/stellarAddress";
import type {
  FeatureFlag,
  FlagEnvironment,
  UpdateFeatureFlagInput,
} from "@/hooks/useFeatureFlags";

const FLAG_KEY_REGEX = /^[a-z][a-z0-9_-]{1,63}$/;

export function validateFlagKey(key: string): string | null {
  const trimmed = key.trim();
  if (!trimmed) return "Flag key is required";
  if (!FLAG_KEY_REGEX.test(trimmed)) {
    return "Flag key must start with a lowercase letter and use only a-z, 0-9, _ or - (2-64 chars)";
  }
  return null;
}

export function validateFlagName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Flag name is required";
  if (trimmed.length < 2 || trimmed.length > 80) {
    return "Flag name must be between 2 and 80 characters";
  }
  return null;
}

export function parseAllowlistInput(raw: string): {
  addresses: string[];
  errors: string[];
} {
  const tokens = raw
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const unique: string[] = [];
  const errors: string[] = [];

  for (const addr of tokens) {
    const err = stellarAddressError(addr);
    if (err) {
      errors.push(`${addr}: ${err}`);
    } else if (!unique.includes(addr)) {
      unique.push(addr);
    }
  }

  return { addresses: unique, errors };
}

export function formatEstimatedShare(
  enabled: boolean,
  percentage: number,
  environment: FlagEnvironment,
  allowlistCount: number,
): string {
  if (!enabled) {
    return "0% of users (flag disabled)";
  }
  const base = `${percentage}% of ${environment} users`;
  if (allowlistCount > 0) {
    return `${base} + ${allowlistCount} allowlisted ${allowlistCount === 1 ? "wallet" : "wallets"}`;
  }
  return base;
}

export interface FlagEditorProps {
  flag?: FeatureFlag | null;
  isNew?: boolean;
  onSave: (input: UpdateFeatureFlagInput) => Promise<unknown> | void;
  onKill?: (key: string, note: string) => Promise<unknown> | void;
  onCancel?: () => void;
  isSaving?: boolean;
  isKilling?: boolean;
  author?: string;
}

export function FlagEditor({
  flag,
  isNew = false,
  onSave,
  onKill,
  onCancel,
  isSaving = false,
  isKilling = false,
  author,
}: FlagEditorProps) {
  const [key, setKey] = useState(flag?.key ?? "");
  const [name, setName] = useState(flag?.name ?? "");
  const [description, setDescription] = useState(flag?.description ?? "");
  const [enabled, setEnabled] = useState(flag?.enabled ?? false);
  const [environment, setEnvironment] = useState<FlagEnvironment>(
    flag?.environment ?? "staging",
  );
  const [percentage, setPercentage] = useState<number>(flag?.percentage ?? 0);
  const [allowlistText, setAllowlistText] = useState(
    flag?.allowlist?.join(", ") ?? "",
  );
  const [note, setNote] = useState("");
  const [confirmKill, setConfirmKill] = useState(false);
  const [killNote, setKillNote] = useState("");

  useEffect(() => {
    setKey(flag?.key ?? "");
    setName(flag?.name ?? "");
    setDescription(flag?.description ?? "");
    setEnabled(flag?.enabled ?? false);
    setEnvironment(flag?.environment ?? "staging");
    setPercentage(flag?.percentage ?? 0);
    setAllowlistText(flag?.allowlist?.join(", ") ?? "");
    setNote("");
    setConfirmKill(false);
    setKillNote("");
  }, [flag]);

  const keyError = useMemo(() => (isNew ? validateFlagKey(key) : null), [isNew, key]);
  const nameError = useMemo(() => validateFlagName(name), [name]);
  const allowlistParsed = useMemo(
    () => parseAllowlistInput(allowlistText),
    [allowlistText],
  );

  const hasErrors = Boolean(
    keyError || nameError || allowlistParsed.errors.length > 0,
  );

  const estimatedShare = formatEstimatedShare(
    enabled,
    percentage,
    environment,
    allowlistParsed.addresses.length,
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (hasErrors) return;
    await onSave({
      key: key.trim(),
      name: name.trim(),
      description: description.trim() || undefined,
      enabled,
      environment,
      percentage,
      allowlist: allowlistParsed.addresses,
      note: note.trim() || "Updated rollout rules",
      author,
    });
    setNote("");
  }

  async function handleConfirmKill() {
    if (!flag || !onKill) return;
    await onKill(flag.key, killNote.trim() || "Emergency kill switch activated");
    setConfirmKill(false);
    setKillNote("");
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle className="text-lg">
          {isNew ? "Create feature flag" : `Edit flag: ${flag?.key}`}
        </CardTitle>
        {!isNew && flag && onKill && (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={!flag.enabled || isKilling}
            onClick={() => setConfirmKill(true)}
            data-testid="kill-switch-button"
          >
            <ShieldAlert className="mr-1.5 h-4 w-4" />
            Kill switch
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-5">
        {confirmKill && flag && (
          <div
            role="alertdialog"
            aria-label="Confirm kill switch"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-4 space-y-3"
          >
            <div className="flex items-start gap-2 text-sm font-medium text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Disable <strong>{flag.name}</strong> ({flag.key}) immediately across{" "}
                {flag.environment}?
              </span>
            </div>
            <Input
              aria-label="Kill switch reason"
              placeholder="Reason for emergency disable (optional)"
              value={killNote}
              onChange={(e) => setKillNote(e.target.value)}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isKilling}
                onClick={handleConfirmKill}
                data-testid="confirm-kill-switch"
              >
                {isKilling ? "Disabling..." : "Confirm disable"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmKill(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isNew && (
            <div className="space-y-1.5">
              <Label htmlFor="flag-key">Flag key</Label>
              <Input
                id="flag-key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="e.g. instant_settlement_v2"
                aria-invalid={Boolean(keyError)}
              />
              {keyError && (
                <p role="alert" className="text-xs text-destructive">
                  {keyError}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="flag-name">Flag name</Label>
            <Input
              id="flag-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Human-readable name"
              aria-invalid={Boolean(nameError)}
            />
            {nameError && (
              <p role="alert" className="text-xs text-destructive">
                {nameError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="flag-environment">Environment</Label>
              <NativeSelect
                id="flag-environment"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as FlagEnvironment)}
              >
                <option value="development">development</option>
                <option value="staging">staging</option>
                <option value="production">production</option>
              </NativeSelect>
            </div>

            <div className="flex items-center justify-between rounded-md border px-3 py-2">
              <Label htmlFor="flag-enabled" className="cursor-pointer">
                Flag enabled
              </Label>
              <Checkbox
                id="flag-enabled"
                role="switch"
                aria-checked={enabled}
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="accent-primary"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="flag-percentage">Rollout percentage</Label>
              <span className="text-sm font-medium tabular-nums">{percentage}%</span>
            </div>
            <Slider
              id="flag-percentage"
              min={0}
              max={100}
              step={1}
              value={percentage}
              onChange={(e) => setPercentage(Number(e.target.value))}
              className="accent-primary"
            />
            <p
              className="text-xs text-muted-foreground"
              data-testid="estimated-affected-share"
            >
              Estimated affected share: <strong>{estimatedShare}</strong>
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="flag-allowlist">Wallet allowlist</Label>
            <Textarea
              id="flag-allowlist"
              rows={2}
              value={allowlistText}
              onChange={(e) => setAllowlistText(e.target.value)}
              placeholder="Comma or newline separated Stellar G... addresses"
              aria-invalid={allowlistParsed.errors.length > 0}
            />
            {allowlistParsed.errors.length > 0 && (
              <p role="alert" className="text-xs text-destructive">
                {allowlistParsed.errors[0]}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="flag-note">Audit note</Label>
            <Input
              id="flag-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Describe why this rule is changing"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              disabled={hasErrors || isSaving}
              data-testid="save-flag-button"
            >
              {isSaving ? "Saving..." : "Save rules"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
