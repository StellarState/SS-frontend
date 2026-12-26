"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { copyToClipboard, TxHash, type Network } from "@/components/ui/tx-hash";
import { TRANSACTION_AUDIT_STAGES, type PlatformTransaction } from "@/lib/api/wallet";

const STATUS_TEXT = {
  pending: "Transaction pending",
  failed: "Transaction failed",
  success: "Transaction confirmed",
};

export function TransactionAuditTimeline({
  transaction,
  network,
}: {
  transaction: PlatformTransaction;
  network: Network;
}) {
  const [copyFeedback, setCopyFeedback] = useState("");
  const diagnosticId = transaction.diagnosticId;

  return (
    <details className="w-full border-t pt-3 text-sm">
      <summary className="cursor-pointer font-medium">Audit timeline</summary>
      <p className="mt-2" role="status">{STATUS_TEXT[transaction.status]}</p>
      <ol className="my-3 space-y-2 border-l pl-4">
        {TRANSACTION_AUDIT_STAGES.map((stage) => {
          const event = transaction.audit?.[stage];
          const timestamp = event?.timestamp ?? (stage === "initiated" ? transaction.createdAt : "");
          const hasTimestamp = Number.isFinite(Date.parse(timestamp));
          return (
            <li key={stage}>
              <span className="font-medium capitalize">{stage}</span>
              {" · "}
              {hasTimestamp ? (
                <time dateTime={timestamp}>{new Date(timestamp).toLocaleString()}</time>
              ) : (
                <span className="text-muted-foreground">Awaiting audit record</span>
              )}
              {event?.eventName && <span className="ml-2 font-mono">{event.eventName}</span>}
              {event?.hash && <TxHash hash={event.hash} network={network} className="ml-2" />}
            </li>
          );
        })}
      </ol>
      {diagnosticId && (
        <div className="flex flex-wrap items-center gap-2">
          <code>{diagnosticId}</code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              const copied = await copyToClipboard(diagnosticId);
              setCopyFeedback(copied ? "Diagnostic ID copied." : "Could not copy diagnostic ID.");
            }}
          >
            Copy diagnostic ID
          </Button>
          <span role="status">{copyFeedback}</span>
        </div>
      )}
    </details>
  );
}
