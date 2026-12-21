"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdminDisputeAction, useAdminDisputes } from "@/hooks/useReviewWorkflows";
import { disputeOverSla, hasReviewRationale } from "@/lib/adminReviewRules";
import type { AdminDisputeCase, DisputeStatus } from "@/lib/api/reviewWorkflows";
import { NativeSelect } from "@/components/ui/native-select";

const STATUS_OPTIONS: Array<{ value: "all" | DisputeStatus; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "assigned", label: "Assigned" },
  { value: "evidence_requested", label: "Evidence requested" },
  { value: "resolved", label: "Resolved" },
  { value: "rejected", label: "Rejected" },
];

function money(amount: number, currency: string): string {
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
}

export function DisputeCaseView({ dispute }: { dispute: AdminDisputeCase }) {
  const overdue = disputeOverSla(dispute.opened_at, dispute.sla_hours);
  return (
    <div className="space-y-5" data-testid={`dispute-case-${dispute.id}`}>
      <section className="grid gap-3 sm:grid-cols-2" aria-label="Dispute parties"><div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Claimant · {dispute.claimant.role}</p><p className="break-all font-mono text-sm">{dispute.claimant.address}</p></div><div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Respondent · {dispute.respondent.role}</p><p className="break-all font-mono text-sm">{dispute.respondent.address}</p></div></section>
      <section className="space-y-2"><h3 className="text-sm font-semibold">Invoice summary</h3><dl className="grid gap-2 text-sm sm:grid-cols-4"><div><dt className="text-xs text-muted-foreground">Invoice</dt><dd>{dispute.invoice_title}</dd></div><div><dt className="text-xs text-muted-foreground">ID</dt><dd className="font-mono text-xs">{dispute.invoice_id}</dd></div><div><dt className="text-xs text-muted-foreground">Amount</dt><dd>{money(dispute.invoice_summary.amount, dispute.invoice_summary.currency)}</dd></div><div><dt className="text-xs text-muted-foreground">Status / due</dt><dd>{dispute.invoice_summary.status} · {new Date(dispute.invoice_summary.due_date).toLocaleDateString()}</dd></div></dl></section>
      <section className="space-y-2"><h3 className="text-sm font-semibold">Evidence</h3>{dispute.evidence.length === 0 ? <p className="text-sm text-muted-foreground">No evidence has been submitted.</p> : <div className="divide-y border-y">{dispute.evidence.map((item) => <article key={item.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto]"><div><a href={item.url} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">{item.title}</a><p className="text-xs text-muted-foreground">{item.type} · {item.note ?? "No note"}</p></div><p className="text-xs text-muted-foreground">{item.submitted_by} · {new Date(item.submitted_at).toLocaleString()}</p></article>)}</div>}</section>
      <section className="space-y-2"><h3 className="text-sm font-semibold">Status timeline</h3>{dispute.timeline.length === 0 ? <p className="text-sm text-muted-foreground">No status events.</p> : <ol className="space-y-3 border-l pl-4">{dispute.timeline.map((event) => <li key={event.id} className="relative text-sm"><span className="absolute -left-[1.3rem] top-1 h-2 w-2 rounded-full bg-primary" /><p>{event.event}</p>{event.rationale && <p className="text-xs text-muted-foreground">{event.rationale}</p>}<p className="text-xs text-muted-foreground">{event.actor} · {new Date(event.created_at).toLocaleString()}</p></li>)}</ol>}</section>
      <section className="rounded-md border border-primary/30 bg-muted/30 p-3" data-testid={`dispute-resolution-preview-${dispute.id}`}><p className="text-xs font-medium text-muted-foreground">On-chain action after resolution</p><p className="mt-1 font-medium">{dispute.resolution_preview.on_chain_action}</p>{dispute.resolution_preview.amount != null && <p className="text-sm">{money(dispute.resolution_preview.amount, dispute.resolution_preview.currency ?? dispute.invoice_summary.currency)}</p>}<p className="mt-2 text-xs text-muted-foreground">{overdue ? "SLA exceeded" : `SLA target: ${dispute.sla_hours} hours`}</p></section>
    </div>
  );
}

export function AdminDisputesConsole() {
  const [status, setStatus] = useState<"all" | DisputeStatus>("open");
  const [age, setAge] = useState<"all" | "under_sla" | "over_sla">("all");
  const [invoiceId, setInvoiceId] = useState("");
  const [selected, setSelected] = useState<AdminDisputeCase | null>(null);
  const [action, setAction] = useState<"assign_to_me" | "request_evidence" | "resolve" | "reject" | null>(null);
  const [rationale, setRationale] = useState("");
  const filters = useMemo(() => ({
    ...(status === "all" ? {} : { status }),
    ...(age === "all" ? {} : { age }),
    ...(invoiceId.trim() ? { invoice_id: invoiceId.trim() } : {}),
  }), [status, age, invoiceId]);
  const queue = useAdminDisputes(filters);
  const actionMutation = useAdminDisputeAction(filters);
  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const openAction = (item: AdminDisputeCase, nextAction: NonNullable<typeof action>) => { setSelected(item); setAction(nextAction); setRationale(""); };
  const confirmAction = () => {
    if (!selected || !action || !hasReviewRationale(rationale)) return;
    actionMutation.mutate({ id: selected.id, action, rationale: rationale.trim() }, { onSuccess: () => { setSelected(null); setAction(null); } });
  };

  return (
    <div className="space-y-4" data-testid="admin-disputes-console">
      <div className="grid gap-3 border-y py-3 sm:grid-cols-3"><div className="space-y-1"><Label htmlFor="dispute-status-filter">Status</Label><NativeSelect id="dispute-status-filter" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>{STATUS_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</NativeSelect></div><div className="space-y-1"><Label htmlFor="dispute-age-filter">Age</Label><NativeSelect id="dispute-age-filter" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={age} onChange={(event) => setAge(event.target.value as typeof age)} data-testid="dispute-age-filter"><option value="all">All ages</option><option value="under_sla">Within SLA</option><option value="over_sla">Over SLA</option></NativeSelect></div><div className="space-y-1"><Label htmlFor="dispute-invoice-filter">Invoice ID</Label><Input id="dispute-invoice-filter" value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)} placeholder="Filter by invoice" data-testid="dispute-invoice-filter" /></div></div>
      {queue.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading disputes…</p> : queue.error ? <p role="alert" className="text-sm text-destructive">Could not load dispute cases.</p> : items.length === 0 ? <p className="border-y py-8 text-center text-sm text-muted-foreground">No disputes match these filters.</p> : <div className="divide-y border-y" data-testid="admin-dispute-list">{items.map((item) => { const overdue = disputeOverSla(item.opened_at, item.sla_hours); return <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={`admin-dispute-row-${item.id}`}><div className="min-w-0"><p className="font-medium">{item.invoice_title} <span className="font-mono text-xs text-muted-foreground">{item.invoice_id}</span></p><p className="text-xs text-muted-foreground">Opened {new Date(item.opened_at).toLocaleString()} · {item.assigned_to ? `Assigned to ${item.assigned_to}` : "Unassigned"}</p></div><div className="flex items-center gap-2"><Badge variant={overdue ? "destructive" : "outline"}>{overdue ? "SLA overdue" : `${item.sla_hours}h SLA`}</Badge><Badge variant="secondary">{item.status.replaceAll("_", " ")}</Badge><Button type="button" size="sm" variant="outline" onClick={() => setSelected(item)} data-testid={`open-dispute-${item.id}`}>Review</Button></div></article>; })}</div>}
      {queue.hasNextPage && <div className="flex justify-center"><Button type="button" variant="outline" disabled={queue.isFetchingNextPage} onClick={() => queue.fetchNextPage()}>{queue.isFetchingNextPage ? "Loading…" : "Load more disputes"}</Button></div>}
      <Dialog open={Boolean(selected) && !action} onOpenChange={(open) => !open && setSelected(null)}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Dispute case {selected?.id}</DialogTitle><DialogDescription>Review parties, evidence, timeline, and the on-chain resolution preview.</DialogDescription></DialogHeader>{selected && <DisputeCaseView dispute={selected} />}<DialogFooter><Button type="button" variant="outline" onClick={() => setSelected(null)}>Close</Button><Button type="button" variant="outline" onClick={() => selected && openAction(selected, "assign_to_me")}>Assign to me</Button><Button type="button" variant="outline" onClick={() => selected && openAction(selected, "request_evidence")}>Request evidence</Button><Button type="button" onClick={() => selected && openAction(selected, "resolve")}>Resolve</Button><Button type="button" variant="destructive" onClick={() => selected && openAction(selected, "reject")}>Reject</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={Boolean(action)} onOpenChange={(open) => !open && setAction(null)}><DialogContent data-testid="dispute-action-dialog"><DialogHeader><DialogTitle>{action === "assign_to_me" ? "Assign dispute to me" : action === "request_evidence" ? "Request more evidence" : action === "resolve" ? "Resolve dispute" : "Reject dispute"}</DialogTitle><DialogDescription>A rationale is required and becomes part of the dispute timeline.</DialogDescription></DialogHeader><div className="space-y-2"><Label htmlFor="dispute-rationale">Rationale</Label><Textarea id="dispute-rationale" value={rationale} onChange={(event) => setRationale(event.target.value)} rows={4} data-testid="dispute-rationale" /></div>{actionMutation.error && <p role="alert" className="text-sm text-destructive">{actionMutation.error.message}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setAction(null)}>Cancel</Button><Button type="button" disabled={!hasReviewRationale(rationale) || actionMutation.isPending} onClick={confirmAction} data-testid="confirm-dispute-action">{actionMutation.isPending ? "Saving…" : "Confirm action"}</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
