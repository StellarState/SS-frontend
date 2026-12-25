"use client";

import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useReviewSuspiciousInvoice, useSuspiciousInvoices } from "@/hooks/useAdminTools";
import type { SuspiciousInvoice, SuspiciousReviewStatus, SuspiciousSignalType } from "@/lib/api/adminTools";
import { formatNumber } from "@/lib/format";
import { formatDateTime } from "@/src/i18n/formatting";
import { NativeSelect } from "@/components/ui/native-select";

const SIGNAL_OPTIONS: Array<{ value: "all" | SuspiciousSignalType; label: string }> = [
  { value: "all", label: "All signals" },
  { value: "document_hash", label: "Same document hash" },
  { value: "invoice_number_debtor", label: "Same invoice number and debtor" },
  { value: "abnormal_amount", label: "Abnormal amount" },
  { value: "recent_account", label: "Recent issuer account" },
];
const STATUS_OPTIONS: Array<{ value: "all" | SuspiciousReviewStatus; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "held", label: "Held" },
  { value: "released", label: "Released" },
  { value: "rejected", label: "Rejected" },
];
const SIGNAL_LABELS: Record<SuspiciousSignalType, string> = {
  document_hash: "Same document hash",
  invoice_number_debtor: "Same invoice number and debtor",
  abnormal_amount: "Abnormal amount versus issuer history",
  recent_account: "Recent issuer account",
};

function formatAmount(amount: number, currency: string): string {
  return `${formatNumber(amount, { maximumFractionDigits: 2 })} ${currency}`;
}

export function InvoiceCompareDrawer({
  invoice,
  onClose,
}: {
  invoice: SuspiciousInvoice | null;
  onClose: () => void;
}) {
  const comparison = invoice?.comparison;
  return (
    <Dialog open={Boolean(invoice)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl" data-testid="invoice-compare-drawer">
        <DialogHeader><DialogTitle>Invoice comparison</DialogTitle><DialogDescription>Review the flagged submission alongside its closest matching record.</DialogDescription></DialogHeader>
        {invoice && (
          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-3 border-t pt-3" data-testid="flagged-invoice-details"><h3 className="font-semibold">Flagged invoice</h3><dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm"><dt className="text-muted-foreground">Title</dt><dd>{invoice.title}</dd><dt className="text-muted-foreground">Invoice ID</dt><dd className="break-all font-mono text-xs">{invoice.id}</dd><dt className="text-muted-foreground">Invoice number</dt><dd>{invoice.invoice_number ?? "—"}</dd><dt className="text-muted-foreground">Debtor</dt><dd>{invoice.debtor_name ?? "—"}</dd><dt className="text-muted-foreground">Amount</dt><dd>{formatAmount(invoice.amount, invoice.currency)}</dd><dt className="text-muted-foreground">Issuer</dt><dd className="break-all font-mono text-xs">{invoice.issuer_address}</dd><dt className="text-muted-foreground">Submitted</dt><dd>{formatDateTime(invoice.submitted_at)}</dd></dl></section>
            <section className="space-y-3 border-t pt-3" data-testid="matching-invoice-details"><h3 className="font-semibold">Matching invoice</h3>{comparison ? <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm"><dt className="text-muted-foreground">Title</dt><dd>{comparison.title}</dd><dt className="text-muted-foreground">Invoice ID</dt><dd className="break-all font-mono text-xs">{comparison.invoice_id}</dd><dt className="text-muted-foreground">Invoice number</dt><dd>{comparison.invoice_number ?? "—"}</dd><dt className="text-muted-foreground">Debtor</dt><dd>{comparison.debtor_name ?? "—"}</dd><dt className="text-muted-foreground">Amount</dt><dd>{formatAmount(comparison.amount, comparison.currency)}</dd><dt className="text-muted-foreground">Issuer</dt><dd className="break-all font-mono text-xs">{comparison.issuer_address}</dd><dt className="text-muted-foreground">Submitted</dt><dd>{formatDateTime(comparison.submitted_at)}</dd><dt className="text-muted-foreground">Document hash</dt><dd className="break-all font-mono text-xs">{comparison.document_hash ?? "—"}</dd></dl> : <p className="text-sm text-muted-foreground">Matching invoice details were not returned by the review service.</p>}</section>
          </div>
        )}
        <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Close comparison</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SuspiciousInvoicesReview() {
  const [signal, setSignal] = useState<"all" | SuspiciousSignalType>("all");
  const [status, setStatus] = useState<"all" | SuspiciousReviewStatus>("pending");
  const [compareInvoice, setCompareInvoice] = useState<SuspiciousInvoice | null>(null);
  const [actionTarget, setActionTarget] = useState<{ invoice: SuspiciousInvoice; action: "hold" | "release" | "reject" } | null>(null);
  const [note, setNote] = useState("");
  const filters = useMemo(() => ({
    ...(signal === "all" ? {} : { signal_type: signal }),
    ...(status === "all" ? {} : { status }),
  }), [signal, status]);
  const query = useSuspiciousInvoices(filters);
  const review = useReviewSuspiciousInvoice(filters);
  const invoices = query.data?.pages.flatMap((page) => page.items) ?? [];
  const pendingCount = query.data?.pages[0]?.pending_review_count ?? invoices.filter((invoice) => invoice.status === "pending").length;

  const openAction = (invoice: SuspiciousInvoice, action: "hold" | "release" | "reject") => {
    setActionTarget({ invoice, action });
    setNote("");
  };
  const submitAction = () => {
    if (!actionTarget || !note.trim()) return;
    review.mutate({ id: actionTarget.invoice.id, action: actionTarget.action, note: note.trim() }, {
      onSuccess: () => setActionTarget(null),
    });
  };

  return (
    <div className="space-y-5" data-testid="suspicious-invoices-review">
      <section className="flex flex-wrap items-end justify-between gap-3 border-y py-4">
        <div><p className="text-xs text-muted-foreground">Pending review</p><p className="text-2xl font-semibold tabular-nums" data-testid="pending-review-count">{pendingCount}</p></div>
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1"><Label htmlFor="suspicious-signal-filter">Signal</Label><NativeSelect id="suspicious-signal-filter" className="h-9 rounded-md border bg-background px-3 text-sm" value={signal} onChange={(event) => setSignal(event.target.value as typeof signal)} data-testid="suspicious-signal-filter">{SIGNAL_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect></div>
          <div className="space-y-1"><Label htmlFor="suspicious-status-filter">Status</Label><NativeSelect id="suspicious-status-filter" className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} data-testid="suspicious-status-filter">{STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect></div>
        </div>
      </section>

      {query.isLoading ? <div className="space-y-3"><div className="h-24 animate-pulse rounded-md bg-muted" /><div className="h-24 animate-pulse rounded-md bg-muted" /></div> : query.error ? <p role="alert" className="text-sm text-destructive">Could not load suspicious invoices.</p> : invoices.length === 0 ? <p className="border-y py-8 text-center text-sm text-muted-foreground">No invoices match these review filters.</p> : (
        <div className="divide-y border-y" data-testid="suspicious-invoice-list">
          {invoices.map((invoice) => {
            const holdAge = invoice.held_at && Number.isFinite(Date.parse(invoice.held_at)) ? formatDistanceToNow(new Date(invoice.held_at), { addSuffix: true }) : null;
            return <article key={invoice.id} className="space-y-3 py-4" data-testid={`suspicious-invoice-${invoice.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{invoice.title}</h2><Badge variant={invoice.status === "rejected" ? "destructive" : invoice.status === "held" ? "secondary" : "outline"}>{invoice.status}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{invoice.invoice_number ?? "No invoice number"} · {invoice.debtor_name ?? "Debtor unavailable"} · {formatAmount(invoice.amount, invoice.currency)}</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{invoice.issuer_address}</p>{holdAge && <p className="mt-1 text-xs text-amber-700" data-testid={`hold-age-${invoice.id}`}>Held {holdAge}</p>}</div><Button type="button" variant="outline" size="sm" disabled={!invoice.comparison && !invoice.signals.some((item) => item.matched_invoice_id)} onClick={() => setCompareInvoice(invoice)} data-testid={`compare-invoice-${invoice.id}`}>Compare invoice</Button></div>
              <ul className="grid gap-2 sm:grid-cols-2">{invoice.signals.map((item, index) => <li key={`${item.type}-${index}`} className="rounded-md border p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{SIGNAL_LABELS[item.type]}</span>{item.confidence != null && <Badge variant="outline">{Math.round(item.confidence * 100)}% match</Badge>}</div><p className="mt-1 text-xs text-muted-foreground">{item.description}</p>{item.matched_invoice_id && <Button variant="ghost" type="button" className="mt-2 text-xs underline underline-offset-2" onClick={() => setCompareInvoice(invoice)}>{item.matched_invoice_title ?? item.matched_invoice_id}</Button>}</li>)}</ul>
              <div className="flex flex-wrap justify-end gap-2 border-t pt-3">{invoice.status !== "held" && invoice.status !== "rejected" && <Button type="button" size="sm" variant="outline" onClick={() => openAction(invoice, "hold")}>Hold</Button>}{invoice.status === "held" && <Button type="button" size="sm" variant="outline" onClick={() => openAction(invoice, "release")}>Release</Button>}{invoice.status !== "rejected" && <Button type="button" size="sm" variant="destructive" onClick={() => openAction(invoice, "reject")}>Reject</Button>}</div>
            </article>;
          })}
        </div>
      )}

      {query.hasNextPage && <div className="flex justify-center"><Button type="button" variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? "Loading…" : "Load more flagged invoices"}</Button></div>}

      <InvoiceCompareDrawer invoice={compareInvoice} onClose={() => setCompareInvoice(null)} />
      <Dialog open={Boolean(actionTarget)} onOpenChange={(open) => !open && setActionTarget(null)}>
        <DialogContent data-testid="suspicious-action-dialog"><DialogHeader><DialogTitle>{actionTarget?.action === "hold" ? "Hold invoice" : actionTarget?.action === "release" ? "Release invoice" : "Reject invoice"}</DialogTitle><DialogDescription>The review note is recorded with this action. The service will notify the issuer.</DialogDescription></DialogHeader><div className="space-y-2"><Label htmlFor="suspicious-action-note">Required note</Label><Input id="suspicious-action-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Explain the review decision" data-testid="suspicious-action-note" /></div>{review.error && <p role="alert" className="text-sm text-destructive">{review.error.message}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setActionTarget(null)}>Cancel</Button><Button type="button" variant={actionTarget?.action === "reject" ? "destructive" : "default"} disabled={!note.trim() || review.isPending} onClick={submitAction} data-testid="submit-suspicious-action">{review.isPending ? "Saving…" : "Confirm action"}</Button></DialogFooter></DialogContent>
      </Dialog>
    </div>
  );
}
