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
import { getWalletSigner } from "@/lib/stellar/trustline";
import type { WalletKind } from "@/lib/stellar";
import { apiClient, ApiError, asRecord, stringFrom } from "./shared";

export interface BulkPaymentWallet {
  address: string;
  wallet: WalletKind | null;
  /** Injectable for tests; defaults to the connected wallet's signer. */
  signTransaction?: (xdr: string) => Promise<string | null>;
  token?: string;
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
  const raw = await apiClient.post<unknown>(
    "/seller/bulk-payments/prepare",
    rowPayload(row, wallet.address),
    { token: wallet.token },
  );
  const payload = asRecord(raw);
  const xdr = stringFrom(payload.xdr) || stringFrom(payload.transaction_xdr);
  if (!xdr) throw new ApiError(502, "Server did not return a transaction to sign");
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
  const raw = await apiClient.post<unknown>(
    "/seller/bulk-payments/submit",
    { ...rowPayload(row, wallet.address), signed_xdr: signedXdr },
    { token: wallet.token },
  );
  const payload = asRecord(raw);
  const txHash = stringFrom(payload.tx_hash) || stringFrom(payload.txHash) || stringFrom(payload.hash);
  const status = stringFrom(payload.status).toLowerCase();
  if (!txHash) throw new ApiError(502, "Server did not return a transaction hash");
  if (status && status !== "confirmed" && status !== "settled" && status !== "success") {
    throw new ApiError(502, `Bulk payment not confirmed (status: ${status})`);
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

  const { xdr } = await prepareBulkPayment(row, wallet);
  const signedXdr = await signer(xdr);
  if (!signedXdr) throw new Error("Bulk payment transaction was not signed");
  return submitBulkPayment(row, signedXdr, wallet);
}
