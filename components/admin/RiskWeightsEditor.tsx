"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRiskWeights } from "@/hooks/useAdminTools";
import { ApiError } from "@/lib/api/shared";
import { validateRiskWeights } from "@/lib/adminPricingRules";
import type { RiskWeightImpactPreview, RiskWeightVersion } from "@/lib/api/adminTools";

export function ImpactPreview({ preview }: { preview: RiskWeightImpactPreview }) {
  return (
    <Card data-testid="risk-impact-preview">
      <CardHeader>
        <CardTitle className="text-base">Impact preview</CardTitle>
        <CardDescription>Server-calculated score movement across {preview.sample_size} invoices.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader><TableRow><TableHead>Score band</TableHead><TableHead className="text-right">Before</TableHead><TableHead className="text-right">After</TableHead></TableRow></TableHeader>
          <TableBody>{preview.score_bands.map((band) => (
            <TableRow key={band.band}><TableCell>{band.band}</TableCell><TableCell className="text-right">{band.before_count}</TableCell><TableCell className="text-right">{band.after_count}</TableCell></TableRow>
          ))}</TableBody>
        </Table>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Sample invoices</h3>
          {preview.sample.map((invoice) => (
            <div key={invoice.invoice_id} className="grid grid-cols-[1fr_auto_auto] gap-3 border-b py-2 text-sm">
              <span className="truncate">{invoice.title}</span><span>{invoice.before_score}</span><span className="font-medium">{invoice.after_score}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function HistoryRow({
  version,
  note,
  disabled,
  onRestore,
}: {
  version: RiskWeightVersion;
  note: string;
  disabled: boolean;
  onRestore: () => void;
}) {
  return (
    <TableRow data-testid={`risk-weight-version-${version.version}`}>
      <TableCell className="font-mono">v{version.version}</TableCell>
      <TableCell>{version.author}</TableCell>
      <TableCell className="max-w-64 truncate" title={version.note}>{version.note}</TableCell>
      <TableCell>{new Date(version.created_at).toLocaleString()}</TableCell>
      <TableCell className="text-right"><Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onRestore}>Restore</Button></TableCell>
    </TableRow>
  );
}

export function RiskWeightsEditor() {
  const { data, isLoading, error, preview, publish, restore } = useRiskWeights();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");

  useEffect(() => {
    if (data) setDrafts(Object.fromEntries(data.factors.map((factor) => [factor.key, String(factor.weight)])));
  }, [data?.version, data?.factors]);

  const weights = useMemo(() => (data?.factors ?? []).map((factor) => ({
    key: factor.key,
    weight: drafts[factor.key] === undefined ? factor.weight : Number(drafts[factor.key]),
  })), [data?.factors, drafts]);
  const errors = data ? validateRiskWeights(weights, data.required_total) : [];
  const isDirty = Boolean(data && weights.some((factor) => factor.weight !== data.factors.find((item) => item.key === factor.key)?.weight));
  const requestError = error instanceof ApiError && error.status === 403;

  if (requestError) return <p role="alert" className="text-sm text-destructive" data-testid="risk-weights-forbidden">Access denied. This wallet is not an admin.</p>;
  if (isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading risk weights…</p>;
  if (error || !data) return <p role="alert" className="text-sm text-destructive">Could not load risk weights.</p>;

  return (
    <div className="space-y-6" data-testid="risk-weights-editor">
      <Card>
        <CardHeader>
          <CardTitle>Risk scoring weights</CardTitle>
          <CardDescription>Version {data.version}. Weights must be non-negative and total {data.required_total}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y">
            {data.factors.map((factor) => {
              const value = drafts[factor.key] ?? String(factor.weight);
              const invalid = value.trim() === "" || !Number.isFinite(Number(value)) || Number(value) < 0;
              return (
                <div key={factor.key} className="grid gap-3 py-3 sm:grid-cols-[1fr_9rem] sm:items-center">
                  <div><Label htmlFor={`risk-weight-${factor.key}`}>{factor.label}</Label><p className="text-xs text-muted-foreground">{factor.description}</p></div>
                  <div className="space-y-1"><Input id={`risk-weight-${factor.key}`} type="number" min="0" step="0.1" value={value} aria-invalid={invalid} onChange={(event) => setDrafts((current) => ({ ...current, [factor.key]: event.target.value }))} data-testid={`risk-weight-input-${factor.key}`} />{invalid && <p className="text-xs text-destructive">Enter a non-negative weight.</p>}</div>
                </div>
              );
            })}
          </div>
          <p className={`text-sm ${errors.length ? "text-destructive" : "text-muted-foreground"}`} data-testid="risk-weight-total">
            Total {weights.reduce((sum, item) => sum + (Number.isFinite(item.weight) ? item.weight : 0), 0)} / {data.required_total}
          </p>
          {errors.map((message) => <p key={message} className="text-xs text-destructive">{message}</p>)}
          <div className="space-y-2"><Label htmlFor="risk-weight-note">Change note</Label><Input id="risk-weight-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why are these weights changing?" data-testid="risk-weight-note" /></div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={!isDirty || errors.length > 0 || preview.isPending} onClick={() => preview.mutate(weights)} data-testid="preview-risk-weights">{preview.isPending ? "Calculating…" : "Preview impact"}</Button>
            <Button type="button" disabled={!isDirty || errors.length > 0 || !note.trim() || publish.isPending} onClick={() => publish.mutate({ weights, note: note.trim() })} data-testid="publish-risk-weights">{publish.isPending ? "Publishing…" : "Publish version"}</Button>
          </div>
          {publish.error && <p role="alert" className="text-sm text-destructive">{publish.error.message}</p>}
          {preview.error && <p role="alert" className="text-sm text-destructive">Could not calculate the impact preview.</p>}
        </CardContent>
      </Card>

      {preview.data && <ImpactPreview preview={preview.data} />}

      <Card>
        <CardHeader><CardTitle>Version history</CardTitle><CardDescription>Published versions include their author, timestamp, and change note. Restoring publishes a new version.</CardDescription></CardHeader>
        <CardContent>
          {data.history.length === 0 ? <p className="text-sm text-muted-foreground">No previous versions.</p> : (
            <div className="overflow-x-auto"><Table data-testid="risk-weight-history"><TableHeader><TableRow><TableHead>Version</TableHead><TableHead>Author</TableHead><TableHead>Change note</TableHead><TableHead>Published</TableHead><TableHead /></TableRow></TableHeader><TableBody>
              {data.history.map((version) => <HistoryRow key={version.version} version={version} note={note} disabled={!note.trim() || restore.isPending} onRestore={() => restore.mutate({ version: version.version, note: note.trim() })} />)}
            </TableBody></Table></div>
          )}
          {restore.error && <p role="alert" className="mt-3 text-sm text-destructive">{restore.error.message}</p>}
          <p className="mt-3 text-xs text-muted-foreground">Add a change note above before restoring a prior version.</p>
        </CardContent>
      </Card>
    </div>
  );
}
