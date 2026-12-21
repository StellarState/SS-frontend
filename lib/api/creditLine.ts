/** Typed credit-line client with explicit degradation (#588). */

import type {
  CreditLine,
  CreditLineEvent,
  CreditLineStatus,
} from "@/lib/creditLine";
import { apiClient, isNotFound } from "./shared";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function statusOf(value: unknown): CreditLineStatus | null {
  return value === "open" || value === "frozen" || value === "closed" ? value : null;
}

function eventOf(value: unknown): CreditLineEvent | null {
  if (!isRecord(value)) return null;
  const amount = numeric(value.amount);
  if (
    typeof value.id !== "string" ||
    (value.type !== "draw" && value.type !== "repay") ||
    amount === null ||
    typeof value.occurredAt !== "string"
  ) {
    return null;
  }
  return { id: value.id, type: value.type, amount, occurredAt: value.occurredAt };
}

/** Returns null when the issuer has no open line or the payload is unusable. */
export function normalizeCreditLine(value: unknown): CreditLine | null {
  if (!isRecord(value)) return null;
  const candidate = "credit_line" in value ? value.credit_line : value;
  if (!isRecord(candidate)) return null;

  const limit = numeric(candidate.limit);
  const drawn = numeric(candidate.drawn);
  const accruedInterest =
    numeric(candidate.accrued_interest) ?? numeric(candidate.accruedInterest) ?? 0;
  const status = statusOf(candidate.status);
  if (limit === null || drawn === null || status === null) return null;

  const history = Array.isArray(candidate.history)
    ? candidate.history.map(eventOf).filter((entry): entry is CreditLineEvent => entry !== null)
    : [];

  return {
    limit,
    drawn,
    accruedInterest,
    status,
    currency: candidate.currency === "USDC" ? "USDC" : "XLM",
    history,
    lastUpdatedAt: typeof candidate.last_updated_at === "string" ? candidate.last_updated_at : null,
  };
}

export async function fetchCreditLine(signal?: AbortSignal): Promise<CreditLine | null> {
  try {
    const payload = await apiClient.get<unknown>("/issuer/credit-line", { signal });
    return normalizeCreditLine(payload);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function drawCreditLine(amount: number): Promise<CreditLine | null> {
  const payload = await apiClient.post<unknown>("/issuer/credit-line/draw", { amount });
  return normalizeCreditLine(payload);
}

export async function repayCreditLine(amount: number): Promise<CreditLine | null> {
  const payload = await apiClient.post<unknown>("/issuer/credit-line/repay", { amount });
  return normalizeCreditLine(payload);
}
