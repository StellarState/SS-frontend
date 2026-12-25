"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  useApprovePartialSettlement,
  usePartialSettlementPreview,
  usePartialSettlements,
  useProposePartialSettlement,
} from "@/hooks/useProtectionFlows";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PartialSettlementInput } from "@/lib/api/protectionFlows";
import { validatePartialSettlementAllocation } from "@/lib/partialSettlement";
import { NativeSelect } from "@/components/ui/native-select";
import { formatNumber } from "@/lib/format";
import { formatDateTime } from "@/src/i18n/formatting";

function formatAmount(amount: number, currency: string): string {
  return `${formatNumber(amount, { maximumFractionDigits: 7 })} ${currency}`;
}

export function PartialSettlementAllocationEditor() {
  const { address, jwt } = useAuth();
  const queue = usePartialSettlements();
  const preview = usePartialSettlementPreview();
  const propose = useProposePartialSettlement();
  const approve = useApprovePartialSettlement();
  const invoices = queue.data?.invoices ?? [];
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [principal, setPrincipal] = useState("");
  const [fees, setFees] = useState("");
  const [reserve, setReserve] = useState("");
  const [previewKey, setPreviewKey] = useState("");
  const selectedInvoice = invoices.find((invoice) => invoice.invoice_id === invoiceId) ?? invoices[0];
  const input = useMemo<PartialSettlementInput>(() => ({
    invoice_id: selectedInvoice?.invoice_id ?? invoiceId,
    amount_received: Number(amount),
    principal: Number(principal),
    fees: Number(fees),
    reserve: Number(reserve),
  }), [selectedInvoice?.invoice_id, invoiceId, amount, principal, fees, reserve]);
  const key = JSON.stringify(input);
  const validation = validatePartialSettlementAllocation(input);
  const capsExceeded = Boolean(selectedInvoice && (
    input.principal > selectedInvoice.principal_due ||
    input.fees > selectedInvoice.fees_due ||
    input.reserve > selectedInvoice.reserve_target
  ));
  const valid = Boolean(selectedInvoice && jwt && input.amount_received > 0 && validation.length === 0 && !capsExceeded);
  const proposals = queue.data?.proposals ?? [];

  const chooseInvoice = (value: string) => {
    setInvoiceId(value);
    const invoice = invoices.find((item) => item.invoice_id === value);
    if (!invoice) return;
    setAmount(String(invoice.payment_received));
    const principalAllocation = Math.min(invoice.principal_due, invoice.payment_received);
    const remaining = Math.max(0, invoice.payment_received - principalAllocation);
    const feeAllocation = Math.min(invoice.fees_due, remaining);
    setPrincipal(String(principalAllocation));
    setFees(String(feeAllocation));
    setReserve(String(Math.max(0, remaining - feeAllocation)));
    setPreviewKey("");
  };

  useEffect(() => {
    if (!invoiceId && invoices[0]) chooseInvoice(invoices[0].invoice_id);
  }, [invoiceId, invoices]);

  const loadPreview = async () => {
    if (!valid) return;
    await preview.mutateAsync(input);
    setPreviewKey(key);
  };

  const submitProposal = async () => {
    if (!valid || previewKey !== key) return;
    await propose.mutateAsync(input);
    setPreviewKey("");
  };

  if (!jwt) return <p className="text-sm text-muted-foreground" data-testid="partial-settlement-auth">Connect an authorized issuer wallet to manage partial settlements.</p>;
  if (queue.isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading partial settlements…</p>;
  if (queue.error) return <p role="alert" className="text-sm text-destructive">Could not load partial settlement obligations.</p>;

  return (
    <div className="space-y-6" data-testid="partial-settlement-editor">
      <Card>
        <CardHeader><CardTitle>Allocate partial payment</CardTitle><CardDescription>Split received funds across principal, fees, and reserve. A second authorized issuer must approve before settlement.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {invoices.length === 0 ? <p className="text-sm text-muted-foreground">No partial payments are awaiting allocation.</p> : (
            <>
              <div className="space-y-1"><Label htmlFor="partial-invoice">Invoice</Label><NativeSelect id="partial-invoice" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={selectedInvoice?.invoice_id ?? ""} onChange={(event) => chooseInvoice(event.target.value)} data-testid="partial-invoice-select">{invoices.map((invoice) => <option key={invoice.invoice_id} value={invoice.invoice_id}>{invoice.title} · {formatAmount(invoice.payment_received, invoice.currency)}</option>)}</NativeSelect></div>
              {selectedInvoice && <p className="text-xs text-muted-foreground">Remaining principal {formatAmount(selectedInvoice.principal_due, selectedInvoice.currency)} · fees due {formatAmount(selectedInvoice.fees_due, selectedInvoice.currency)} · reserve target {formatAmount(selectedInvoice.reserve_target, selectedInvoice.currency)}</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {([
                  ["amount-received", "Payment received", amount, setAmount],
                  ["allocation-principal", "Principal", principal, setPrincipal],
                  ["allocation-fees", "Fees", fees, setFees],
                  ["allocation-reserve", "Reserve", reserve, setReserve],
                ] as const).map(([id, label, value, setter]) => <div key={id} className="space-y-1"><Label htmlFor={id}>{label}</Label><Input id={id} type="number" min="0" step="0.0000001" value={value} onChange={(event) => { setter(event.target.value); setPreviewKey(""); }} data-testid={id} /></div>)}
              </div>
              <p className={`text-sm ${validation.length || capsExceeded ? "text-destructive" : "text-muted-foreground"}`} data-testid="allocation-total">
                Allocated {formatAmount(input.principal + input.fees + input.reserve, selectedInvoice?.currency ?? "XLM")} of {formatAmount(input.amount_received, selectedInvoice?.currency ?? "XLM")}
              </p>
              {validation.map((message) => <p key={message} className="text-xs text-destructive">{message}</p>)}
              {capsExceeded && <p role="alert" className="text-xs text-destructive">Allocation exceeds at least one outstanding principal, fee, or reserve amount.</p>}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={!valid || preview.isPending} onClick={loadPreview} data-testid="preview-partial-allocation">{preview.isPending ? "Calculating…" : "Preview distributions"}</Button><Button type="button" disabled={!valid || previewKey !== key || propose.isPending} onClick={submitProposal} data-testid="propose-partial-allocation">{propose.isPending ? "Submitting…" : "Submit for approval"}</Button></div>
              {preview.error && <p role="alert" className="text-sm text-destructive">Could not calculate the allocation preview.</p>}
              {preview.data && previewKey === key && <div className="overflow-x-auto" data-testid="partial-distribution-preview"><Table><TableHeader><TableRow><TableHead>Investor</TableHead><TableHead className="text-right">Principal</TableHead><TableHead className="text-right">Fees</TableHead><TableHead className="text-right">Reserve</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader><TableBody>{preview.data.distributions.map((row) => <TableRow key={row.investor_address}><TableCell className="font-mono text-xs">{row.investor_address}</TableCell><TableCell className="text-right">{formatAmount(row.principal, selectedInvoice?.currency ?? "XLM")}</TableCell><TableCell className="text-right">{formatAmount(row.fees, selectedInvoice?.currency ?? "XLM")}</TableCell><TableCell className="text-right">{formatAmount(row.reserve, selectedInvoice?.currency ?? "XLM")}</TableCell><TableCell className="text-right font-medium">{formatAmount(row.total, selectedInvoice?.currency ?? "XLM")}</TableCell></TableRow>)}</TableBody></Table></div>}
            </>
          )}
        </CardContent>
      </Card>

      <section className="space-y-3" data-testid="partial-settlement-proposals"><h2 className="text-lg font-semibold">Approval and receipts</h2>{proposals.length === 0 ? <p className="border-y py-6 text-sm text-muted-foreground">No allocation proposals or receipts yet.</p> : <div className="divide-y border-y">{proposals.map((proposal) => <article key={proposal.id} className="space-y-3 py-4" data-testid={`partial-proposal-${proposal.id}`}><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-medium">{proposal.invoice_title}</h3><p className="text-xs text-muted-foreground">Proposed by <span className="font-mono">{proposal.proposed_by}</span> · {formatDateTime(proposal.created_at)}</p></div><span className="text-sm capitalize">{proposal.status.replaceAll("_", " ")}</span></div>{proposal.status === "pending_approval" && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Approval is recorded by the settlement service and must come from an authorized issuer.</p><Button type="button" size="sm" disabled={!address || address === proposal.proposed_by || approve.isPending} title={address === proposal.proposed_by ? "A proposer cannot approve their own allocation" : undefined} onClick={() => approve.mutate(proposal.id)} data-testid={`approve-partial-${proposal.id}`}>{approve.isPending ? "Approving…" : "Approve allocation"}</Button></div>}{proposal.receipt && <div className="border-l-2 border-primary pl-3 text-sm" data-testid={`partial-receipt-${proposal.id}`}><p className="font-medium">Final settlement receipt</p><p>{formatAmount(proposal.receipt.amount_distributed, selectedInvoice?.currency ?? "XLM")} distributed · {formatDateTime(proposal.receipt.settled_at)}</p><p className="break-all font-mono text-xs text-muted-foreground">Transaction {proposal.receipt.tx_hash}</p></div>}</article>)}</div>}</section>
    </div>
  );
}
