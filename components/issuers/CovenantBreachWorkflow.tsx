"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCovenantBreaches, useCreateCovenantProposal, useVoteOnCovenantProposal } from "@/hooks/useProtectionFlows";
import { covenantVoteProgress } from "@/lib/covenantVoting";
import type { CovenantBreach, CovenantProposal } from "@/lib/api/protectionFlows";
import { NativeSelect } from "@/components/ui/native-select";

const ACTION_LABELS: Record<CovenantProposal["action"], string> = {
  waiver: "Waiver",
  extension: "Extension",
  restructuring: "Restructuring",
};

function formatPrincipal(amount: number): string {
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })} XLM`;
}

function CureProposalForm({ breach }: { breach: CovenantBreach }) {
  const mutation = useCreateCovenantProposal(breach.id);
  const [action, setAction] = useState<CovenantProposal["action"]>("waiver");
  const [terms, setTerms] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!terms.trim() || !evidence) return;
    await mutation.mutateAsync({ action, proposed_terms: terms.trim(), evidence });
    setTerms("");
    setEvidence(null);
  };

  return (
    <form className="space-y-3 border-t pt-4" onSubmit={submit} data-testid={`cure-proposal-form-${breach.id}`}>
      <h3 className="text-sm font-semibold">Propose a cure</h3>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <div className="space-y-1"><Label htmlFor={`cure-action-${breach.id}`}>Proposal type</Label><NativeSelect id={`cure-action-${breach.id}`} className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={action} onChange={(event) => setAction(event.target.value as CovenantProposal["action"])}><option value="waiver">Waiver</option><option value="extension">Extension</option><option value="restructuring">Restructuring</option></NativeSelect></div>
        <div className="space-y-1"><Label htmlFor={`cure-terms-${breach.id}`}>Proposed cure terms</Label><Input id={`cure-terms-${breach.id}`} value={terms} onChange={(event) => setTerms(event.target.value)} placeholder="Describe the requested waiver, extension, or restructure" data-testid={`cure-terms-${breach.id}`} /></div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div className="space-y-1"><Label htmlFor={`cure-evidence-${breach.id}`}>Breach evidence</Label><Input id={`cure-evidence-${breach.id}`} type="file" accept=".pdf,image/*" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} required data-testid={`cure-evidence-${breach.id}`} /></div><Button type="submit" disabled={!terms.trim() || !evidence || mutation.isPending} data-testid={`submit-cure-${breach.id}`}>{mutation.isPending ? "Submitting…" : "Submit proposal"}</Button></div>
      {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message}</p>}
    </form>
  );
}

function ProposalVote({ proposal, vote, busy }: { proposal: CovenantProposal; vote: (proposalId: string, value: "approve" | "reject") => void; busy: boolean }) {
  const progress = covenantVoteProgress(proposal);
  return (
    <div className="space-y-3 border-l-2 pl-4" data-testid={`covenant-proposal-${proposal.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{ACTION_LABELS[proposal.action]} · {proposal.proposed_terms}</p><p className="text-xs text-muted-foreground">Proposed by <span className="font-mono">{proposal.proposer}</span> · Expires {new Date(proposal.expires_at).toLocaleString()}</p></div><Badge variant={proposal.status === "approved" ? "default" : proposal.status === "rejected" || proposal.status === "expired" ? "destructive" : "outline"}>{proposal.status}</Badge></div>
      <div className="space-y-1">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Participation {formatPrincipal(progress.participation_principal)} / {formatPrincipal(proposal.eligible_principal)}</span><span>{progress.participation_percentage.toFixed(1)}% · quorum {proposal.quorum_percentage}%</span></div>
        <div role="progressbar" aria-label={`${ACTION_LABELS[proposal.action]} vote participation`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, progress.participation_percentage)} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.min(100, progress.participation_percentage)}%` }} /></div>
        <div className="flex flex-wrap justify-between gap-2 text-xs"><span>Approve: {formatPrincipal(proposal.approval_principal)} ({progress.approval_percentage.toFixed(1)}% of votes)</span><span>Reject: {formatPrincipal(proposal.rejection_principal)}</span><span>{progress.quorum_met ? "Quorum reached" : "Quorum not reached"}</span></div>
      </div>
      {proposal.status === "open" && (
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" size="sm" variant="outline" disabled={!progress.can_vote || busy} onClick={() => vote(proposal.id, "reject")} data-testid={`vote-reject-${proposal.id}`}>Reject</Button><Button type="button" size="sm" disabled={!progress.can_vote || busy} onClick={() => vote(proposal.id, "approve")} data-testid={`vote-approve-${proposal.id}`}>Approve</Button></div>
      )}
      {proposal.status === "open" && !progress.can_vote && <p role="status" className="text-xs text-destructive">Voting is closed because the proposal has expired.</p>}
      {proposal.outcome && <p className="text-xs text-muted-foreground">Outcome: {proposal.outcome}</p>}
    </div>
  );
}

function BreachCard({ breach, onVote, busy }: { breach: CovenantBreach; onVote: (id: string, vote: "approve" | "reject") => void; busy: boolean }) {
  return (
    <Card data-testid={`covenant-breach-${breach.id}`}>
      <CardHeader><div className="flex flex-wrap items-start justify-between gap-2"><div><CardTitle className="text-base">{breach.covenant_name}</CardTitle><CardDescription>Measured {breach.measured_value} {breach.unit} · threshold {breach.threshold} {breach.unit}</CardDescription></div><Badge variant="destructive">Breach</Badge></div></CardHeader>
      <CardContent className="space-y-5">
        <p className="text-xs text-muted-foreground">Breached {new Date(breach.breached_at).toLocaleString()}</p>
        <section className="space-y-2"><h3 className="text-sm font-semibold">Breach evidence</h3>{breach.evidence.length === 0 ? <p className="text-xs text-muted-foreground">No evidence has been filed.</p> : <ul className="divide-y border-y">{breach.evidence.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><a href={entry.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{entry.name}</a><time className="text-xs text-muted-foreground" dateTime={entry.submitted_at}>{new Date(entry.submitted_at).toLocaleDateString()}</time></li>)}</ul>}</section>
        {breach.proposals.length > 0 && <section className="space-y-4"><h3 className="text-sm font-semibold">Cure proposals and investor votes</h3>{breach.proposals.map((proposal) => <ProposalVote key={proposal.id} proposal={proposal} vote={onVote} busy={busy} />)}</section>}
        <CureProposalForm breach={breach} />
        <section className="space-y-2 border-t pt-4" data-testid={`covenant-timeline-${breach.id}`}><h3 className="text-sm font-semibold">Covenant timeline</h3>{breach.timeline.length === 0 ? <p className="text-xs text-muted-foreground">No breach events recorded yet.</p> : <ol className="space-y-2">{breach.timeline.map((event) => <li key={event.id} className="border-l pl-3 text-sm"><p>{event.event}{event.details ? ` · ${event.details}` : ""}</p><p className="text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString()} · <span className="font-mono">{event.actor}</span></p></li>)}</ol>}</section>
      </CardContent>
    </Card>
  );
}

export function CovenantBreachWorkflow() {
  const { jwt } = useAuth();
  const breaches = useCovenantBreaches();
  const voteMutation = useVoteOnCovenantProposal();

  if (!jwt) return <p className="text-sm text-muted-foreground">Authenticate with an issuer or investor wallet to view covenant proposals.</p>;
  if (breaches.isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading covenant breaches…</p>;
  if (breaches.error) return <p role="alert" className="text-sm text-destructive">Could not load covenant breach proposals.</p>;
  if (!breaches.data?.length) return <p className="border-y py-8 text-center text-sm text-muted-foreground">No covenant breaches require review.</p>;

  return <div className="space-y-4" data-testid="covenant-breach-workflow">{breaches.data.map((breach) => <BreachCard key={breach.id} breach={breach} busy={voteMutation.isPending} onVote={(proposalId, vote) => voteMutation.mutate({ proposalId, vote })} />)}</div>;
}
