import { API_BASE, authHeaders } from "./shared";
import { arrayFrom, asRecord, isRecord, optionalStringField } from "@/lib/unknown";
import type { ContractRegistryResponse } from "./admin";
import { ApiForbiddenError, readAccountError } from "./errors";

export async function fetchContractRegistry(
  token?: string,
): Promise<ContractRegistryResponse> {
  const res = await fetch(`${API_BASE}/admin/contracts`, {
    headers: authHeaders(token),
  });
  if (res.status === 403) throw new ApiForbiddenError();
  if (!res.ok) throw new Error("Failed to fetch contract registry");
  return res.json();
}

/* ─── Investor account settings (#444) ──────────────────────────────────── */

export interface AccountProfile {
  display_name: string;
  avatar_url: string | null;
  preferred_currency: "XLM" | "USD";
  timezone: string;
}

export interface AccountSession {
  id: string;
  device: string;
  ip_address: string | null;
  last_active_at: string;
  is_current: boolean;
}

export interface TwoFactorSetup {
  secret: string;
  otpauth_url: string;
}

export async function fetchAccountProfile(
  token?: string,
): Promise<AccountProfile> {
  const res = await fetch(`${API_BASE}/users/me`, {
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to load profile");
  return res.json();
}

export async function updateAccountProfile(
  patch: Partial<AccountProfile>,
  token?: string,
): Promise<AccountProfile> {
  const res = await fetch(`${API_BASE}/users/me`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify(patch),
  });
  if (!res.ok) return readAccountError(res, "Failed to save profile");
  return res.json();
}

export async function fetchAccountSessions(
  token?: string,
): Promise<AccountSession[]> {
  const res = await fetch(`${API_BASE}/users/me/sessions`, {
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to load sessions");
  return res.json();
}

export async function revokeAccountSession(
  sessionId: string,
  token?: string,
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/users/me/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "DELETE",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) return readAccountError(res, "Failed to revoke session");
}

export async function startTwoFactorSetup(
  token?: string,
): Promise<TwoFactorSetup> {
  const res = await fetch(`${API_BASE}/users/me/2fa/setup`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to start two-factor setup");
  return res.json();
}

export async function confirmTwoFactorSetup(
  code: string,
  token?: string,
): Promise<void> {
  const res = await fetch(`${API_BASE}/users/me/2fa/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) return readAccountError(res, "Invalid verification code");
}

/* ─── Privacy settings: data export and account deletion ──────────────── */

export interface DataExportStatus {
  status: "pending" | "ready" | "failed";
  download_url?: string;
  expires_at?: string;
  error_message?: string;
  polling_interval_ms?: number;
}

export interface DeletionRequest {
  grace_period_end: string;
}

export interface DeletionBlockingReason {
  reason: string;
  details?: string;
}

/** 409 from the account-deletion endpoint, with what blocks deletion. */
export class AccountDeletionConflictError extends Error {
  readonly status = 409;
  readonly blocking_reasons: DeletionBlockingReason[];

  constructor(blockingReasons: DeletionBlockingReason[]) {
    super("Cannot delete account");
    this.name = "AccountDeletionConflictError";
    this.blocking_reasons = blockingReasons;
  }
}

/**
 * Narrows a caught `unknown` to the deletion-conflict shape. Structural, so
 * an error rebuilt across a boundary (or a test double) still narrows, but
 * every blocking reason is validated before it reaches the UI.
 */
export function isAccountDeletionConflictError(
  error: unknown,
): error is AccountDeletionConflictError {
  if (error instanceof AccountDeletionConflictError) return true;
  if (!isRecord(error) || error.status !== 409) return false;
  return (
    Array.isArray(error.blocking_reasons) &&
    error.blocking_reasons.every(
      (reason) => isRecord(reason) && typeof reason.reason === "string",
    )
  );
}

function normalizeDeletionBlockingReasons(
  input: unknown,
): DeletionBlockingReason[] {
  return arrayFrom(input).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.reason !== "string") return [];
    const details = optionalStringField(entry, ["details"]);
    return [{ reason: entry.reason, ...(details ? { details } : {}) }];
  });
}

export async function requestDataExport(
  token?: string,
): Promise<DataExportStatus> {
  const res = await fetch(`${API_BASE}/users/me/data-export`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to request data export");
  return res.json();
}

export async function pollDataExportStatus(
  token?: string,
): Promise<DataExportStatus> {
  const res = await fetch(`${API_BASE}/users/me/data-export`, {
    headers: authHeaders(token),
  });
  if (!res.ok) return readAccountError(res, "Failed to check export status");
  return res.json();
}

export async function requestAccountDeletion(
  token?: string,
): Promise<DeletionRequest> {
  const res = await fetch(`${API_BASE}/users/me/account-deletion`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (res.status === 409) {
    const data: unknown = await res.json().catch(() => null);
    throw new AccountDeletionConflictError(
      normalizeDeletionBlockingReasons(asRecord(data).blocking_reasons),
    );
  }
  if (!res.ok)
    return readAccountError(res, "Failed to request account deletion");
  return res.json();
}

export async function cancelAccountDeletion(token?: string): Promise<void> {
  const res = await fetch(`${API_BASE}/users/me/account-deletion`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok)
    return readAccountError(res, "Failed to cancel deletion request");
}

// ─── Issuer reputation (#490) ────────────────────────────────────────────

export interface IssuerReputationEvent {
  id: string;
  /** e.g. "settled_on_time", "settled_late", "defaulted". */
  event_type: string;
  date: string;
  score_delta: number;
}

export interface OnboardingBonus {
  /** `true` once the wallet has claimed the bonus on its first investment. */
  is_claimed: boolean;
  /** Bonus yield in basis points; the chip falls back to 50 (0.5%) when absent. */
  bonus_yield_bps?: number;
}

/** Resolves `null` when the backend has no record of the wallet (404). */
export async function fetchOnboardingBonus(
  wallet: string,
): Promise<OnboardingBonus | null> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/onboarding-bonus`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch onboarding bonus");
  return res.json();
}

/* ─── Investor alert preferences (#531) ────────────────────────────────────── */
