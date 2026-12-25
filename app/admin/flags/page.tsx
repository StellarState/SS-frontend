"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { FlagEditor } from "@/components/admin/FlagEditor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import {
  useFeatureFlags,
  type UpdateFeatureFlagInput,
} from "@/hooks/useFeatureFlags";
import { usePageTitle } from "@/hooks/usePageTitle";
import { resolveAdminRoleFromToken } from "@/lib/adminSession";

export function FeatureFlagsPage() {
  usePageTitle("Feature flags");
  const router = useRouter();
  const { jwt, address, isInitializing } = useAuth();
  const role = resolveAdminRoleFromToken(jwt);
  const isAdmin = role === "admin";

  useEffect(() => {
    if (!isInitializing && !isAdmin) {
      router.replace("/");
    }
  }, [isInitializing, isAdmin, router]);

  const {
    flags,
    isLoading,
    error,
    updateFlagAsync,
    isUpdating,
    killFlagAsync,
    isKilling,
  } = useFeatureFlags();

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const selectedFlag = useMemo(() => {
    if (isCreating) return null;
    if (selectedKey) {
      return flags.find((f) => f.key === selectedKey) ?? flags[0] ?? null;
    }
    return flags[0] ?? null;
  }, [flags, selectedKey, isCreating]);

  if (isInitializing || !isAdmin) {
    return null;
  }

  async function handleSave(input: UpdateFeatureFlagInput) {
    const saved = await updateFlagAsync(input);
    setIsCreating(false);
    setSelectedKey(saved.key);
  }

  async function handleKill(key: string, note: string) {
    await killFlagAsync({ key, note, author: address ?? "admin" });
  }

  return (
    <main className="container mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Feature flags</h1>
          <p className="text-sm text-muted-foreground">
            Manage gradual rollouts, wallet allowlists, and emergency kill switches.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setIsCreating(true)}
          data-testid="new-flag-button"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          New flag
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Flags ({flags.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading feature flags...</p>
            ) : flags.length === 0 ? (
              <p className="text-sm text-muted-foreground">No feature flags configured.</p>
            ) : (
              <ul className="space-y-2" data-testid="feature-flags-list">
                {flags.map((flag) => {
                  const isSelected = !isCreating && selectedFlag?.key === flag.key;
                  return (
                    <li key={flag.key}>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setIsCreating(false);
                          setSelectedKey(flag.key);
                        }}
                        className={`h-auto w-full justify-start whitespace-normal rounded-md border p-3 text-left transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{flag.name}</span>
                          <Badge variant={flag.enabled ? "default" : "secondary"}>
                            {flag.enabled ? "Enabled" : "Disabled"}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <code>{flag.key}</code>
                          <span>• {flag.environment}</span>
                          <span>• {flag.percentage}%</span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Last change: {flag.updatedBy} ({flag.updatedAt})
                        </p>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-7">
          {(isCreating || selectedFlag) && (
            <FlagEditor
              flag={selectedFlag}
              isNew={isCreating}
              onSave={handleSave}
              onKill={handleKill}
              onCancel={isCreating ? () => setIsCreating(false) : undefined}
              isSaving={isUpdating}
              isKilling={isKilling}
              author={address ?? "admin"}
            />
          )}

          {selectedFlag && !isCreating && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Change history</CardTitle>
              </CardHeader>
              <CardContent>
                {selectedFlag.history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
                ) : (
                  <ul className="space-y-3" data-testid="flag-history-list">
                    {selectedFlag.history.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-md border p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{entry.author}</span>
                          <Badge
                            variant={
                              entry.action === "killed" ? "destructive" : "outline"
                            }
                          >
                            {entry.action}
                          </Badge>
                        </div>
                        <p className="mt-1 text-muted-foreground">{entry.note}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {entry.timestamp}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}

export default FeatureFlagsPage;
