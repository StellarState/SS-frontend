/** Domain API client: account (#864). */

import { ApiError, apiClient } from "./shared";

export type WalletActivityType =
  | "buy"
  | "sell"
  | "transfer"
  | "burn"
  | "dividend"
  | "reinvestment";

export interface WalletActivityEvent {
  id: string;
  type: WalletActivityType;
  keyId?: string;
  keyName: string;
  amount: number;
  createdAt: string;
  counterparty?: string;
  direction?: "in" | "out";
}

export interface WalletActivityResponse {
  events: WalletActivityEvent[];
  has_more: boolean;
  next_cursor: string | null;
}

const WALLET_ACTIVITY_TYPES: WalletActivityType[] = [
  "buy",
  "sell",
  "transfer",
  "burn",
  "dividend",
  "reinvestment",
];

function normalizeActivityType(raw: any): WalletActivityType {
  const value = String(raw ?? "").toLowerCase();
  return WALLET_ACTIVITY_TYPES.includes(value as WalletActivityType)
    ? (value as WalletActivityType)
    : "transfer";
}

function normalizeWalletActivityEvent(raw: any): WalletActivityEvent {
  return {
    id: raw.id ?? raw.event_id ?? raw.eventId ?? "",
    type: normalizeActivityType(raw.type ?? raw.event_type ?? raw.eventType),
    keyId: raw.keyId ?? raw.key_id ?? undefined,
    keyName:
      raw.keyName ?? raw.key_name ?? raw.key_title ?? raw.keyTitle ?? "Key",
    amount: Number(raw.amount ?? raw.quantity ?? 0),
    createdAt: raw.createdAt ?? raw.created_at ?? raw.timestamp ?? "",
    counterparty: raw.counterparty ?? raw.counter_party ?? undefined,
    direction: raw.direction ?? undefined,
  };
}

export async function fetchWalletActivity(
  address: string,
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<WalletActivityResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const payload = await apiClient.get<{
    events?: unknown[];
    activity?: unknown[];
    has_more?: boolean;
    next_cursor?: string | null;
  }>(`/wallets/${encodeURIComponent(address)}/activity?${params}`, {
    token,
    signal,
  });
  const events = Array.isArray(payload)
    ? payload
    : (payload.events ?? payload.activity ?? []);

  return {
    events: events.map(normalizeWalletActivityEvent),
    has_more: payload.has_more ?? payload.hasMore ?? false,
    next_cursor: payload.next_cursor ?? payload.nextCursor ?? null,
  };
}

/* ─── Wallet transaction history (issue #294) ───────────────────────────── */

export const PLATFORM_TRANSACTION_TYPES = [
  "invest",
  "claim",
  "list",
  "cancel",
  "settle",
] as const;

export type PlatformTransactionType =
  (typeof PLATFORM_TRANSACTION_TYPES)[number];

export type PlatformTransactionStatus = "success" | "pending" | "failed";

export const TRANSACTION_AUDIT_STAGES = [
  "initiated", "signed", "submitted", "confirmed", "settled",
] as const;

export type TransactionAuditStage = (typeof TRANSACTION_AUDIT_STAGES)[number];

export interface TransactionAuditEvent {
  timestamp: string;
  hash?: string;
  eventName?: string;
}

export interface PlatformTransaction {
  id: string;
  type: PlatformTransactionType;
  amount: number;
  currency: string;
  status: PlatformTransactionStatus;
  createdAt: string;
  /** On-chain hash; absent while a transaction has not been submitted. */
  txHash: string | null;
  invoiceId?: string;
  invoiceTitle?: string;
  audit?: Partial<Record<TransactionAuditStage, TransactionAuditEvent>>;
  diagnosticId?: string;
}

export interface PlatformTransactionsResponse {
  transactions: PlatformTransaction[];
  has_more: boolean;
  next_cursor: string | null;
}

/** Maps the backend's spellings onto the five labels the page shows. */
const TRANSACTION_TYPE_ALIASES: Record<string, PlatformTransactionType> = {
  invest: "invest",
  investment: "invest",
  buy: "invest",
  claim: "claim",
  claim_returns: "claim",
  list: "list",
  listing: "list",
  list_fraction: "list",
  cancel: "cancel",
  cancel_listing: "cancel",
  settle: "settle",
  settlement: "settle",
};

function normalizeTransactionStatus(raw: unknown): PlatformTransactionStatus {
  const value = String(raw ?? "").toLowerCase();
  if (["failed", "error", "reverted"].includes(value)) return "failed";
  if (["pending", "submitted", "processing"].includes(value)) return "pending";
  return "success";
}

function normalizeTransactionAudit(raw: unknown): PlatformTransaction["audit"] {
  if (!raw || typeof raw !== "object") return undefined;
  const audit: NonNullable<PlatformTransaction["audit"]> = {};
  for (const stage of TRANSACTION_AUDIT_STAGES) {
    const event = (raw as Record<string, unknown>)[stage];
    if (!event || typeof event !== "object") continue;
    const { timestamp, hash, event_name: eventName } = event as Record<string, unknown>;
    if (typeof timestamp !== "string" || !/(Z|[+-]\d{2}:\d{2})$/i.test(timestamp)
      || !Number.isFinite(Date.parse(timestamp))) continue;
    audit[stage] = {
      timestamp,
      hash: typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash) ? hash : undefined,
      eventName: typeof eventName === "string" && /^[a-z0-9_]{1,64}$/i.test(eventName)
        ? eventName : undefined,
    };
  }
  return Object.keys(audit).length ? audit : undefined;
}

function normalizePlatformTransaction(raw: any): PlatformTransaction | null {
  const rawType = String(raw?.type ?? raw?.tx_type ?? raw?.event_type ?? "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const type = TRANSACTION_TYPE_ALIASES[rawType];
  if (!type) return null;
  return {
    id: String(raw.id ?? raw.tx_hash ?? raw.hash ?? ""),
    type,
    amount: Number(raw.amount ?? 0),
    currency: raw.currency ?? raw.asset ?? "XLM",
    status: normalizeTransactionStatus(raw.status),
    createdAt: raw.created_at ?? raw.createdAt ?? raw.timestamp ?? "",
    txHash: raw.tx_hash ?? raw.txHash ?? raw.hash ?? null,
    invoiceId: raw.invoice_id ?? raw.invoiceId ?? undefined,
    invoiceTitle: raw.invoice_title ?? raw.invoiceTitle ?? undefined,
    audit: normalizeTransactionAudit(raw.audit),
    diagnosticId: typeof raw.diagnostic_id === "string"
      && /^diag_[a-z0-9_-]{1,64}$/i.test(raw.diagnostic_id) ? raw.diagnostic_id : undefined,
  };
}

/**
 * One page of the connected wallet's platform transactions, newest first.
 * Types outside the five the page understands are dropped.
 */
export async function fetchWalletTransactions(
  address: string,
  options: { cursor?: string; type?: PlatformTransactionType } = {},
  token?: string,
  signal?: AbortSignal,
): Promise<PlatformTransactionsResponse> {
  const params = new URLSearchParams();
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.type) params.set("type", options.type);

  const payload = await apiClient.get<{
    transactions?: unknown[];
    events?: unknown[];
    has_more?: boolean;
    hasMore?: boolean;
    next_cursor?: string | null;
    nextCursor?: string | null;
  }>(`/wallets/${encodeURIComponent(address)}/transactions?${params}`, {
    token,
    signal,
  });
  const rows = Array.isArray(payload)
    ? payload
    : (payload.transactions ?? payload.events ?? []);

  return {
    transactions: rows
      .map(normalizePlatformTransaction)
      .filter(
        (t: PlatformTransaction | null): t is PlatformTransaction => t !== null,
      ),
    has_more: payload.has_more ?? payload.hasMore ?? false,
    next_cursor: payload.next_cursor ?? payload.nextCursor ?? null,
  };
}

/** Subscription status for key-gated content */
export interface SubscriptionStatus {
  isSubscribed: boolean;
  keyBalance: number;
  minimumRequired: number;
  expiryDate?: string | null;
}

/** Fetches subscription status for a wallet against a specific key */
export async function fetchSubscriptionStatus(
  keyId: string,
  walletAddress: string,
  token?: string,
  signal?: AbortSignal,
): Promise<SubscriptionStatus> {
  const params = new URLSearchParams({
    wallet: walletAddress,
  });

  const payload = await apiClient.get<Record<string, any>>(
    `/keys/${keyId}/subscription?${params}`,
    { token, signal },
  );
  return {
    isSubscribed: payload.isSubscribed ?? payload.is_subscribed ?? false,
    keyBalance: payload.keyBalance ?? payload.key_balance ?? 0,
    minimumRequired: payload.minimumRequired ?? payload.minimum_required ?? 1,
    expiryDate: payload.expiryDate ?? payload.expiry_date ?? null,
  };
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
  signal?: AbortSignal,
): Promise<AccountProfile> {
  return apiClient.get<AccountProfile>("/users/me", { token, signal });
}

export async function updateAccountProfile(
  patch: Partial<AccountProfile>,
  token?: string,
): Promise<AccountProfile> {
  return apiClient.patch<AccountProfile>("/users/me", patch, { token });
}

export async function fetchAccountSessions(
  token?: string,
  signal?: AbortSignal,
): Promise<AccountSession[]> {
  return apiClient.get<AccountSession[]>("/users/me/sessions", { token, signal });
}

export async function revokeAccountSession(
  sessionId: string,
  token?: string,
): Promise<void> {
  await apiClient.delete<void>(
    `/users/me/sessions/${encodeURIComponent(sessionId)}`,
    { token, parseAs: "void" },
  );
}

export async function startTwoFactorSetup(
  token?: string,
): Promise<TwoFactorSetup> {
  return apiClient.post<TwoFactorSetup>("/users/me/2fa/setup", undefined, {
    token,
  });
}

export async function confirmTwoFactorSetup(
  code: string,
  token?: string,
): Promise<void> {
  await apiClient.post<void>(
    "/users/me/2fa/confirm",
    { code },
    { token, parseAs: "void" },
  );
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

export async function requestDataExport(
  token?: string,
): Promise<DataExportStatus> {
  return apiClient.post<DataExportStatus>("/users/me/data-export", undefined, {
    token,
  });
}

export async function pollDataExportStatus(
  token?: string,
  signal?: AbortSignal,
): Promise<DataExportStatus> {
  return apiClient.get<DataExportStatus>("/users/me/data-export", {
    token,
    signal,
  });
}

export async function requestAccountDeletion(
  token?: string,
): Promise<DeletionRequest> {
  try {
    return await apiClient.post<DeletionRequest>(
      "/users/me/account-deletion",
      undefined,
      { token },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const data = (error.details ?? {}) as {
        blocking_reasons?: DeletionBlockingReason[];
      };
      const conflict = new ApiError(409, "Cannot delete account", {
        code: "CONFLICT",
        details: data,
      });
      (
        conflict as unknown as { blocking_reasons: DeletionBlockingReason[] }
      ).blocking_reasons = data.blocking_reasons || [];
      throw conflict;
    }
    throw error;
  }
}

export async function cancelAccountDeletion(token?: string): Promise<void> {
  await apiClient.delete<void>("/users/me/account-deletion", {
    token,
    parseAs: "void",
  });
}

export async function fetchPlatformActivity(
  limit = 20,
  signal?: AbortSignal,
): Promise<PlatformActivityEvent[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  const payload = await apiClient.get<{
    events?: unknown[];
    activity?: unknown[];
  }>(`/activity?${params}`, { signal });
  const events = Array.isArray(payload)
    ? payload
    : (payload.events ?? payload.activity ?? []);
  return events.map(normalizePlatformActivityEvent).slice(0, limit);
}

export interface PlatformActivityEvent {
  id: string;
  type: PlatformActivityEventType;
  invoice_id: string;
  title: string;
  amount?: number;
  created_at: string;
}

export type PlatformActivityEventType =
  | "new_investment"
  | "invoice_funded"
  | "invoice_settled"
  | "new_listing";

function normalizePlatformActivityEvent(raw: any): PlatformActivityEvent {
  return {
    id: String(raw.id ?? raw.event_id ?? raw.eventId ?? ""),
    type: normalizePlatformActivityType(
      raw.type ?? raw.event_type ?? raw.eventType,
    ),
    invoice_id: String(raw.invoice_id ?? raw.invoiceId ?? raw.invoice ?? ""),
    title: String(raw.title ?? raw.invoice_title ?? raw.description ?? ""),
    amount:
      raw.amount !== undefined && raw.amount !== null
        ? Number(raw.amount)
        : undefined,
    created_at: String(raw.created_at ?? raw.createdAt ?? raw.timestamp ?? ""),
  };
}

function normalizePlatformActivityType(raw: any): PlatformActivityEventType {
  const v = String(raw ?? "").toLowerCase();
  if ((PLATFORM_ACTIVITY_TYPES as string[]).includes(v))
    return v as PlatformActivityEventType;
  // Tolerate backend aliases.
  if (v === "investment" || v === "new investment") return "new_investment";
  if (v === "funded" || v === "invoice fully funded") return "invoice_funded";
  if (v === "settled" || v === "settlement") return "invoice_settled";
  if (v === "listing" || v === "new invoice") return "new_listing";
  return "new_listing";
}

const PLATFORM_ACTIVITY_TYPES: PlatformActivityEventType[] = [
  "new_investment",
  "invoice_funded",
  "invoice_settled",
  "new_listing",
];
