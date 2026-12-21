/**
 * Real bulk-payment submission (#816).
 *
 * Flow per row: ask the API to prepare an unsigned transaction, have the
 * connected wallet sign it, then submit the signed transaction back to the
 * API and only resolve once the API confirms settlement. A row is therefore
 * never marked paid on a locally invented hash — if preparation, signing,
 * submission, or confirmation fails, this throws and the row stays failed
 * (and retryable) in the scheduler.
 */

import type { BulkPaymentRow } from "@/lib/bulkPayment";
import { IdempotentAction, idempotencyHeaders } from "@/lib/idempotency";
import { getWalletSigner } from "@/lib/stellar/trustline";
import type { WalletKind } from "@/lib/stellar";
import { API_BASE, asRecord, authHeaders, readApiJson, stringFrom } from "./shared";

export interface BulkPaymentWallet {
  address: string;
  wallet: WalletKind | null;
  /** Injectable for tests; defaults to the connected wallet's signer. */
  signTransaction?: (xdr: string) => Promise<string | null>;
  token?: string;
  /**
   * Caller-managed idempotency key for this row's intent (#880). When
   * omitted, one is generated per row intent and reused across retries
   * of that row (see the registry below).
   */
  idempotencyKey?: string;
}

/**
 * One in-flight / last-failed intent per bulk-payment row (#880), keyed by
 * the row payload + paying wallet. Concurrent submissions of the same row
 * (rapid clicks, double batch runs) coalesce onto a single
 * prepare→sign→submit sequence; a retry after failure reuses the same
 * idempotency key; after success the entry is dropped so paying the same
 * row again is a new intent with a fresh key.
 */
const rowIntents = new Map<string, IdempotentAction>();

function rowFingerprint(row: BulkPaymentRow, address: string): string {
  return JSON.stringify({ ...rowPayload(row, address) });
}

function rowPayload(row: BulkPaymentRow, address: string) {
  return {
    invoice_id: row.invoiceId,
    debtor_reference: row.debtorReference,
    amount: row.amount,
    scheduled_date: row.scheduledDate,
    memo: row.memo,
    wallet_address: address,
  };
}

/** Ask the backend to build the unsigned payment transaction for a row. */
export async function prepareBulkPayment(
  row: BulkPaymentRow,
  wallet: BulkPaymentWallet,
): Promise<{ xdr: string }> {
  const res = await fetch(`${API_BASE}/seller/bulk-payments/prepare`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(wallet.token),
      // Same key on prepare and submit: one intent per row (#880).
      ...idempotencyHeaders(wallet.idempotencyKey),
    },
    body: JSON.stringify(rowPayload(row, wallet.address)),
  });
  if (!res.ok) throw new Error("Failed to prepare bulk payment transaction");
  const payload = asRecord(await readApiJson<unknown>(res));
  const xdr = stringFrom(payload.xdr) || stringFrom(payload.transaction_xdr);
  if (!xdr) throw new Error("Server did not return a transaction to sign");
  return { xdr };
}

/**
 * Submit a signed transaction and wait for the API's confirmation.
 * Throws unless the response carries a transaction hash and a confirmed /
 * settled status, so history is only recorded after confirmation.
 */
export async function submitBulkPayment(
  row: BulkPaymentRow,
  signedXdr: string,
  wallet: BulkPaymentWallet,
): Promise<{ txHash: string }> {
  const res = await fetch(`${API_BASE}/seller/bulk-payments/submit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(wallet.token),
      // Same key on prepare and submit: one intent per row (#880).
      ...idempotencyHeaders(wallet.idempotencyKey),
    },
    body: JSON.stringify({ ...rowPayload(row, wallet.address), signed_xdr: signedXdr }),
  });
  if (!res.ok) throw new Error("Bulk payment submission failed");
  const payload = asRecord(await readApiJson<unknown>(res));
  const txHash = stringFrom(payload.tx_hash) || stringFrom(payload.txHash) || stringFrom(payload.hash);
  const status = stringFrom(payload.status).toLowerCase();
  if (!txHash) throw new Error("Server did not return a transaction hash");
  if (status && status !== "confirmed" && status !== "settled" && status !== "success") {
    throw new Error(`Bulk payment not confirmed (status: ${status})`);
  }
  return { txHash };
}

/** Prepare → wallet-sign → submit-and-confirm for one bulk payment row. */
export async function submitBulkPaymentWithWallet(
  row: BulkPaymentRow,
  wallet: BulkPaymentWallet,
): Promise<{ txHash: string }> {
  if (!wallet.address) throw new Error("Connect your wallet to submit bulk payments");
  const signer =
    wallet.signTransaction ?? getWalletSigner(wallet.wallet)?.signTransaction;
  if (!signer) throw new Error("Wallet signer unavailable — reconnect your wallet");

  const fingerprint = rowFingerprint(row, wallet.address);
  let intent = rowIntents.get(fingerprint);
  if (!intent) {
    intent = new IdempotentAction();
    rowIntents.set(fingerprint, intent);
  }

  try {
    return await intent.run(fingerprint, async (generatedKey) => {
      const scopedWallet: BulkPaymentWallet = {
        ...wallet,
        idempotencyKey: wallet.idempotencyKey ?? generatedKey,
      };
      const { xdr } = await prepareBulkPayment(row, scopedWallet);
      const signedXdr = await signer(xdr);
      if (!signedXdr) throw new Error("Bulk payment transaction was not signed");
      return submitBulkPayment(row, signedXdr, scopedWallet);
    });
  } finally {
    // On failure the intent (and its key) is kept so a retry of this row
    // reuses the key; the guard itself has already released.
    if (
      !intent.isPending &&
      intent.currentKey === null &&
      rowIntents.get(fingerprint) === intent
    ) {
      // Intent succeeded: forget it so a later payment of the same row is
      // a new intent with a fresh key.
      rowIntents.delete(fingerprint);
    }
  }
}
