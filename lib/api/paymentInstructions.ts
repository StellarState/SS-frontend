/** Public payment instructions for a confirmation token (#608). */

import { apiClient, ApiError, isCancelledError } from "./shared";
import { somaRecord, somaString } from "./somaShared";
import { StrKey } from "stellar-sdk";
import { classifyTokenFailure, type TokenFailure } from "@/lib/paymentUri";

export type PaymentStage = "received" | "matched" | "settled";

export interface PaymentInstructions {
  amountDue: number;
  lateInterest: number;
  remainingAmount?: number;
  destination: string;
  memo: string;
  dueAt: string;
  stages: Record<PaymentStage, boolean>;
}

export type PaymentInstructionsResult =
  | { ok: true; instructions: PaymentInstructions }
  | { ok: false; failure: TokenFailure };

export async function fetchPaymentInstructions(
  token: string,
  signal?: AbortSignal,
): Promise<PaymentInstructionsResult> {
  if (!token) return { ok: false, failure: "invalid" };

  try {
    const payload = await apiClient.get<unknown>(
      `/payment-instructions/${encodeURIComponent(token)}`,
      { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal },
    );

    const root = somaRecord(payload);
    const destination = somaString(root.destination ?? root.destination_account);
    const memo = somaString(root.memo ?? root.reference);
    if (!StrKey.isValidEd25519PublicKey(destination) || !memo.trim() ||
        new TextEncoder().encode(memo).byteLength > 28) {
      return { ok: false, failure: "invalid" };
    }
    // This endpoint historically returns native Stellar payments.
    if (root.currency !== undefined && root.currency !== "XLM") {
      return { ok: false, failure: "unavailable" };
    }
    const amount = root.amount_due ?? root.amountDue;
    const remaining = root.remaining_amount ?? root.remainingAmount;
    const amountDue = parseAmount(amount);
    const remainingAmount = remaining === undefined ? undefined : parseAmount(remaining);
    const lateInterest = parseAmount(root.late_interest ?? root.lateInterest ?? 0);
    if (amountDue === undefined || lateInterest === undefined ||
        (remaining !== undefined && remainingAmount === undefined)) {
      return { ok: false, failure: "unavailable" };
    }

    const stages = somaRecord(root.stages ?? root.status);
    return {
      ok: true,
      instructions: {
        amountDue,
        lateInterest,
        ...(remainingAmount === undefined ? {} : { remainingAmount }),
        destination,
        memo,
        dueAt: somaString(root.due_at ?? root.dueAt),
        stages: {
          received: (stages.received ?? stages.payment_received) === true,
          matched: (stages.matched ?? stages.payment_matched) === true,
          settled: (stages.settled ?? stages.invoice_settled) === true,
        },
      },
    };
  } catch (error) {
    if (isCancelledError(error)) throw error;
    if (error instanceof ApiError && error.status > 0) {
      return { ok: false, failure: classifyTokenFailure(error.status, error.details ?? null) };
    }
    return { ok: false, failure: "unavailable" };
  }
}

function parseAmount(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  if (!/^\d+(?:\.\d{1,7})?$/.test(String(value))) return undefined;
  const amount = Number(value);
  return Number.isSafeInteger(Math.round(amount * 10_000_000)) ? amount : undefined;
}
