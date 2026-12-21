"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useReviewScreeningMatch, useScreeningQueue } from "@/hooks/useReviewWorkflows";
import { hasReviewRationale, screeningIsOverdue, screeningQueueAgeHours } from "@/lib/adminReviewRules";
import type { ScreeningMatch, ScreeningStatus } from "@/lib/api/reviewWorkflows";
import { NativeSelect } from "@/components/ui/native-select";

function formatStrength(value: number): string {
  const percentage = value <= 1 ? value * 100 : value;
  return `${Math.max(0, Math.min(100, percentage)).toFixed(0)}%`;
}

export function ScreeningDetailDrawer({
  match,
  open,
  onOpenChange,
  onDecision,
  busy,
}: {
  match: ScreeningMatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDecision: (decision: "clear" | "confirm", note: string) => void;
  busy: boolean;
}) {
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState<"clear" | "confirm">("clear");
  const submit = () => {
    if (!match || !hasReviewRationale(note)) return;
    onDecision(decision, note.trim());
  };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setNote(""); onOpenChange(next); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="screening-detail-drawer">
        <DialogHeader><DialogTitle>Screening match review</DialogTitle><DialogDescription>Review matched fields and the subject&apos;s KYC summary before recording a decision.</DialogDescription></DialogHeader>
        {match && <div className="space-y-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Subject</dt><dd>{match.subject_name} · {match.subject_type}</dd></div><div><dt className="text-xs text-muted-foreground">Reference</dt><dd className="font-mono">{match.masked_reference}</dd></div><div><dt className="text-xs text-muted-foreground">Provider</dt><dd>{match.provider}</dd></div><div><dt className="text-xs text-muted-foreground">Match strength</dt><dd>{formatStrength(match.match_strength)}</dd></div></dl>
          <section className="space-y-2"><h3 className="text-sm font-semibold">Matched fields</h3>{match.matched_fields.length === 0 ? <p className="text-sm text-muted-foreground">No field-level detail returned.</p> : <div className="divide-y border-y">{match.matched_fields.map((field, index) => <div key={`${field.subject_field}-${index}`} className="grid gap-1 py-2 text-sm sm:grid-cols-3"><span>{field.subject_field} / {field.list_field}</span><span>{field.subject_value} ↔ {field.matched_value}</span><span className="text-xs text-muted-foreground">{formatStrength(field.confidence)} confidence</span></div>)}</div>}</section>
          <section className="space-y-2 rounded-md border p-3" data-testid="screening-kyc-summary"><h3 className="text-sm font-semibold">KYC summary</h3><dl className="grid gap-2 text-sm sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Tier</dt><dd>{match.kyc_summary.tier}</dd></div><div><dt className="text-xs text-muted-foreground">Status</dt><dd>{match.kyc_summary.status}</dd></div><div><dt className="text-xs text-muted-foreground">Country</dt><dd>{match.kyc_summary.country ?? "Not provided"}</dd></div><div><dt className="text-xs text-muted-foreground">Submitted</dt><dd>{match.kyc_summary.submitted_at ? new Date(match.kyc_summary.submitted_at).toLocaleDateString() : "—"}</dd></div></dl><p className="text-xs text-muted-foreground">Documents: {match.kyc_summary.documents.join(", ") || "None listed"}</p></section>
          <div className="space-y-2 border-t pt-4"><Label htmlFor="screening-decision">Decision</Label><NativeSelect id="screening-decision" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)}><option value="clear">Clear match</option><option value="confirm">Confirm match</option></NativeSelect><Label htmlFor="screening-review-note">Audit note</Label><Input id="screening-review-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Explain the decision" data-testid="screening-review-note" /></div>
          {match.reviewer && <p className="text-xs text-muted-foreground" data-testid="screening-review-audit">Reviewed by {match.reviewer}{match.reviewed_at ? ` · ${new Date(match.reviewed_at).toLocaleString()}` : ""}{match.review_note ? ` · ${match.review_note}` : ""}</p>}
        </div>}
        <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Close</Button><Button type="button" disabled={!match || !hasReviewRationale(note) || busy} onClick={submit} data-testid="submit-screening-decision">{busy ? "Recording…" : decision === "clear" ? "Clear match" : "Confirm match"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ScreeningReviewQueue() {
  const [status, setStatus] = useState<ScreeningStatus>("POTENTIAL_MATCH");
  const [selected, setSelected] = useState<ScreeningMatch | null>(null);
  const queue = useScreeningQueue({ status });
  const review = useReviewScreeningMatch(status);
  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const decide = (decision: "clear" | "confirm", note: string) => {
    if (!selected) return;
    review.mutate({ id: selected.id, decision, note }, { onSuccess: () => setSelected(null) });
  };

  return (
    <div className="space-y-4" data-testid="screening-review-queue">
      <div className="flex flex-wrap items-end justify-between gap-3 border-y py-3"><div className="space-y-1"><Label htmlFor="screening-status-filter">Status</Label><NativeSelect id="screening-status-filter" className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value as ScreeningStatus)} data-testid="screening-status-filter"><option value="POTENTIAL_MATCH">Potential match</option><option value="CLEARED">Cleared</option><option value="CONFIRMED">Confirmed</option></NativeSelect></div><p className="text-sm text-muted-foreground">{items.length} loaded</p></div>
      {queue.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading screening queue…</p> : queue.error ? <p role="alert" className="text-sm text-destructive">Could not load screening review queue.</p> : items.length === 0 ? <p className="border-y py-8 text-center text-sm text-muted-foreground">No screening records in this status.</p> : (
        <div className="overflow-x-auto border-y"><table className="w-full min-w-[860px] text-sm" data-testid="screening-queue-table"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="px-3 py-2">Subject</th><th className="px-3 py-2">Reference</th><th className="px-3 py-2">Provider / checked</th><th className="px-3 py-2">Match</th><th className="px-3 py-2">Queue age</th><th className="px-3 py-2">Status</th><th className="px-3 py-2" /></tr></thead><tbody>{items.map((match) => {
          const checkedAt = match.queued_at ?? match.checked_at;
          const age = screeningQueueAgeHours(checkedAt);
          const overdue = screeningIsOverdue(checkedAt);
          return <tr key={match.id} className="border-t" data-testid={`screening-row-${match.id}`}><td className="px-3 py-3">{match.subject_name}<span className="block text-xs capitalize text-muted-foreground">{match.subject_type}</span></td><td className="px-3 py-3 font-mono">{match.masked_reference}</td><td className="px-3 py-3">{match.provider}<span className="block text-xs text-muted-foreground">{new Date(match.checked_at).toLocaleString()}</span></td><td className="px-3 py-3">{formatStrength(match.match_strength)}</td><td className="px-3 py-3">{age === null ? "—" : `${age.toFixed(1)}h`}{overdue && <Badge variant="destructive" className="ml-2">Over 48h</Badge>}</td><td className="px-3 py-3"><Badge variant="outline">{match.status}</Badge></td><td className="px-3 py-3 text-right"><Button type="button" size="sm" variant="outline" onClick={() => setSelected(match)} data-testid={`open-screening-${match.id}`}>Review</Button></td></tr>;
        })}</tbody></table></div>
      )}
      {queue.hasNextPage && <div className="flex justify-center"><Button type="button" variant="outline" disabled={queue.isFetchingNextPage} onClick={() => queue.fetchNextPage()}>{queue.isFetchingNextPage ? "Loading…" : "Load more"}</Button></div>}
      <ScreeningDetailDrawer match={selected} open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)} onDecision={decide} busy={review.isPending} />
    </div>
  );
}
