"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { usePayoutAttempts, usePayoutRetryPreview, useRetryPayoutAttempt, useUnmatchedPayments } from "@/hooks/useAdminTools";
import type { PayoutAttempt, PayoutAttemptStatus } from "@/lib/api/adminTools";
import { canRetryPayout } from "@/lib/adminPayoutRules";
import { formatNumber } from "@/lib/format";
import { formatDateTime } from "@/src/i18n/formatting";

const STATUS_OPTIONS: Array<{ value: PayoutAttemptStatus; label: string }> = [
  { value: "failed", label: "Failed" },
  { value: "pending", label: "Pending" },
  { value: "unmatched", label: "Unmatched" },
];

function formatAmount(amount: number, currency: string): string {
  return `${formatNumber(amount, { maximumFractionDigits: 7 })} ${currency}`;
}

function formatOldestAge(timestamp: string | null): string {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return "No open items";
  return formatDistanceToNow(new Date(timestamp), { addSuffix: true });
}

function PayoutAttemptRow({
  attempt,
  preview,
  retry,
  onPreview,
}: {
  attempt: PayoutAttempt;
  preview: ReturnType<typeof usePayoutRetryPreview>;
  retry: ReturnType<typeof useRetryPayoutAttempt>;
  onPreview: (id: string) => void;
}) {
  const feePreview = preview.data;
  const hasPreview = preview.variables === attempt.id && feePreview;
  const atLimit = attempt.attempt_count >= attempt.max_attempts;

  return (
    <tr className="border-t align-top" data-testid={`payout-attempt-${attempt.id}`}>
      <td className="px-3 py-3"><p className="font-medium">{attempt.invoice_title}</p><p className="font-mono text-xs text-muted-foreground">{attempt.invoice_id}</p></td>
      <td className="px-3 py-3 font-mono text-xs">{attempt.investor_address}</td>
      <td className="px-3 py-3 text-right tabular-nums">{formatAmount(attempt.amount, attempt.currency)}</td>
      <td className="px-3 py-3 text-center tabular-nums">{attempt.attempt_count} / {attempt.max_attempts}{atLimit && <span className="block text-xs text-destructive">Escalate</span>}</td>
      <td className="max-w-64 px-3 py-3 text-xs text-destructive">{attempt.last_error || "No error detail"}</td>
      <td className="max-w-48 px-3 py-3 font-mono text-xs">{attempt.tx_hash || "—"}</td>
      <td className="px-3 py-3 text-right">
        {attempt.status === "failed" && !atLimit && (
          <div className="space-y-2">
            {hasPreview ? (
              <div className="min-w-40 rounded-md border p-2 text-left text-xs" data-testid={`retry-fee-preview-${attempt.id}`}>
                <p>Retry fee: {formatAmount(feePreview.fee_amount, feePreview.currency)}</p>
                <p>{feePreview.attempt_count} / {feePreview.max_attempts} attempts used</p>
                {!canRetryPayout(feePreview) ? <p className="mt-1 text-destructive">Escalation required before another attempt</p> : (
                  <Button type="button" size="sm" className="mt-2 w-full" disabled={retry.isPending} onClick={() => retry.mutate(attempt.id)} data-testid={`retry-payout-${attempt.id}`}>Confirm retry</Button>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <Button type="button" size="sm" variant="outline" disabled={preview.isPending} onClick={() => onPreview(attempt.id)} data-testid={`preview-retry-${attempt.id}`}>{preview.isPending && preview.variables === attempt.id ? "Loading fee…" : "Preview retry"}</Button>
                {preview.variables === attempt.id && preview.error && <p role="alert" className="max-w-40 text-left text-xs text-destructive">Could not load retry fee.</p>}
              </div>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

export function UnmatchedPaymentsList() {
  const query = useUnmatchedPayments();
  const [invoiceIds, setInvoiceIds] = useState<Record<string, string>>({});
  const payments = query.data?.pages.flatMap((page) => page.items) ?? [];

  if (query.isLoading) return <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>;
  if (query.error) return <p role="alert" className="text-sm text-destructive">Could not load unmatched payments.</p>;
  if (payments.length === 0) return <p className="border-y py-8 text-center text-sm text-muted-foreground">No unmatched incoming payments.</p>;

  return (
    <section className="space-y-4" data-testid="unmatched-payments-list">
      <div className="divide-y border-y">
        {payments.map((payment) => (
          <article key={payment.id} className="grid gap-3 py-4 lg:grid-cols-[1fr_auto] lg:items-center" data-testid={`unmatched-payment-${payment.id}`}>
            <div className="space-y-1"><p className="font-medium">{formatAmount(payment.amount, payment.currency)} · {payment.source}</p><p className="text-xs text-muted-foreground">Received {formatDateTime(payment.received_at)} {payment.reference && `· Reference ${payment.reference}`}</p><p className="break-all font-mono text-xs">{payment.tx_hash}</p></div>
            <div className="flex flex-col gap-2 sm:flex-row"><Input aria-label={`Invoice id for payment ${payment.id}`} placeholder="Invoice ID" value={invoiceIds[payment.id] ?? ""} onChange={(event) => setInvoiceIds((current) => ({ ...current, [payment.id]: event.target.value }))} data-testid={`match-invoice-input-${payment.id}`} /><Button type="button" size="sm" disabled={!invoiceIds[payment.id]?.trim() || query.match.isPending} onClick={() => query.match.mutate({ paymentId: payment.id, invoiceId: invoiceIds[payment.id].trim() })} data-testid={`match-payment-${payment.id}`}>Match</Button></div>
          </article>
        ))}
      </div>
      {query.hasNextPage && <div className="flex justify-center"><Button type="button" variant="outline" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? "Loading…" : "Load more unmatched payments"}</Button></div>}
    </section>
  );
}

export function PayoutConsole() {
  const [status, setStatus] = useState<PayoutAttemptStatus>("failed");
  const failed = usePayoutAttempts({ status: "failed" });
  const pending = usePayoutAttempts({ status: "pending" });
  const retryPreview = usePayoutRetryPreview();
  const retry = useRetryPayoutAttempt();
  const activeQuery = status === "failed" ? failed : pending;
  const attempts = activeQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const summary = failed.data?.pages[0]?.summary ?? pending.data?.pages[0]?.summary;

  return (
    <div className="space-y-6" data-testid="payout-console">
      <section className="grid grid-cols-2 gap-3 border-y py-4 sm:grid-cols-4" aria-label="Payout status summary" data-testid="payout-summary-strip">
        <div><p className="text-xs text-muted-foreground">Failed</p><p className="text-xl font-semibold tabular-nums">{summary?.failed_total ?? "—"}</p></div>
        <div><p className="text-xs text-muted-foreground">Pending</p><p className="text-xl font-semibold tabular-nums">{summary?.pending_total ?? "—"}</p></div>
        <div><p className="text-xs text-muted-foreground">Unmatched</p><p className="text-xl font-semibold tabular-nums">{summary?.unmatched_total ?? "—"}</p></div>
        <div><p className="text-xs text-muted-foreground">Oldest open item</p><p className="text-sm font-medium">{formatOldestAge(summary?.oldest_created_at ?? null)}</p></div>
      </section>

      <div className="flex flex-wrap gap-1 border-b" role="tablist" aria-label="Payout status">
        {STATUS_OPTIONS.map((option) => <Button variant="ghost" key={option.value} type="button" role="tab" aria-selected={status === option.value} className={`border-b-2 px-3 py-2 text-sm ${status === option.value ? "border-primary font-semibold" : "border-transparent text-muted-foreground"}`} onClick={() => setStatus(option.value)} data-testid={`payout-tab-${option.value}`}>{option.label}</Button>)}
      </div>

      {status === "unmatched" ? <UnmatchedPaymentsList /> : activeQuery.isLoading ? (
        <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : activeQuery.error ? (
        <p role="alert" className="text-sm text-destructive">Could not load payout attempts.</p>
      ) : attempts.length === 0 ? (
        <p className="border-y py-8 text-center text-sm text-muted-foreground">No {status} payout attempts.</p>
      ) : (
        <div className="overflow-x-auto border-y"><table className="w-full min-w-[980px] text-sm" data-testid="payout-attempts-table"><thead><tr className="text-left text-xs uppercase text-muted-foreground"><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Investor</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2 text-center">Attempts</th><th className="px-3 py-2">Last error</th><th className="px-3 py-2">Transaction</th><th className="px-3 py-2 text-right">Action</th></tr></thead><tbody>
          {attempts.map((attempt) => <PayoutAttemptRow key={attempt.id} attempt={attempt} preview={retryPreview} retry={retry} onPreview={(id) => retryPreview.mutate(id)} />)}
        </tbody></table></div>
      )}

      {status !== "unmatched" && activeQuery.hasNextPage && <div className="flex justify-center"><Button type="button" variant="outline" disabled={activeQuery.isFetchingNextPage} onClick={() => activeQuery.fetchNextPage()}>{activeQuery.isFetchingNextPage ? "Loading…" : "Load more attempts"}</Button></div>}
    </div>
  );
}
