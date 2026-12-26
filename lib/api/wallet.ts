import { API_BASE, authHeaders } from "./shared";
import { asRecord, firstDefined, isRecord, nullableStringField, numberField, optionalNumberField, optionalStringField, stringField, stringFrom } from "@/lib/unknown";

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

function normalizeActivityType(input: unknown): WalletActivityType {
  const value = stringFrom(input).toLowerCase();
  return WALLET_ACTIVITY_TYPES.find((option) => option === value) ?? "transfer";
}

function normalizeWalletActivityEvent(input: unknown): WalletActivityEvent {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id", "event_id", "eventId"]),
    type: normalizeActivityType(
      firstDefined(raw, ["type", "event_type", "eventType"]),
    ),
    keyId: optionalStringField(raw, ["keyId", "key_id"]),
    keyName: stringField(
      raw,
      ["keyName", "key_name", "key_title", "keyTitle"],
      "Key",
    ),
    amount: numberField(raw, ["amount", "quantity"]),
    createdAt: stringField(raw, ["createdAt", "created_at", "timestamp"]),
    counterparty: optionalStringField(raw, ["counterparty", "counter_party"]),
    direction: (() => {
      const direction = firstDefined(raw, ["direction"]);
      return direction === "in" || direction === "out" ? direction : undefined;
    })(),
  };
}

export async function fetchWalletActivity(
  address: string,
  cursor?: string,
  token?: string,
): Promise<WalletActivityResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(
    `${API_BASE}/wallets/${encodeURIComponent(address)}/activity?${params}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch wallet activity");

  const payload = await res.json();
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

function normalizeTransactionAudit(input: unknown): PlatformTransaction["audit"] {
  if (!isRecord(input)) return undefined;
  const audit: NonNullable<PlatformTransaction["audit"]> = {};
  for (const stage of TRANSACTION_AUDIT_STAGES) {
    const event = input[stage];
    if (!isRecord(event)) continue;
    const { timestamp, hash, event_name: eventName } = event;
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

function normalizePlatformTransaction(
  input: unknown,
): PlatformTransaction | null {
  const raw = asRecord(input);
  const rawType = stringField(raw, ["type", "tx_type", "event_type"])
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const type = TRANSACTION_TYPE_ALIASES[rawType];
  if (!type) return null;
  const diagnosticId = raw.diagnostic_id;
  return {
    id: stringField(raw, ["id", "tx_hash", "hash"]),
    type,
    amount: numberField(raw, ["amount"]),
    currency: stringField(raw, ["currency", "asset"], "XLM"),
    status: normalizeTransactionStatus(raw.status),
    createdAt: stringField(raw, ["created_at", "createdAt", "timestamp"]),
    txHash: nullableStringField(raw, ["tx_hash", "txHash", "hash"]),
    invoiceId: optionalStringField(raw, ["invoice_id", "invoiceId"]),
    invoiceTitle: optionalStringField(raw, ["invoice_title", "invoiceTitle"]),
    audit: normalizeTransactionAudit(raw.audit),
    diagnosticId:
      typeof diagnosticId === "string" &&
      /^diag_[a-z0-9_-]{1,64}$/i.test(diagnosticId)
        ? diagnosticId
        : undefined,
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
): Promise<PlatformTransactionsResponse> {
  const params = new URLSearchParams();
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.type) params.set("type", options.type);

  const res = await fetch(
    `${API_BASE}/wallets/${encodeURIComponent(address)}/transactions?${params}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch transactions");

  const payload = await res.json();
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

export interface WhitelistEntry {
  address: string;
  addedAt?: string;
}

export interface WhitelistResponse {
  entries: WhitelistEntry[];
  whitelist_enabled: boolean;
  has_more: boolean;
  next_cursor: string | null;
}

export const RESALE_INVOICE_TYPES: readonly string[] = [
  "trade_receivable",
  "supply_chain",
  "promissory_note",
  "equipment_lease",
  "service_contract",
];

export interface ResaleListing {
  id: string;
  invoice_id: string;
  invoice_title: string;
  invoice_type: string;
  quantity: number;
  remaining_quantity: number;
  /** Price per fraction, in XLM. */
  ask_price: number;
  /** Value of one fraction at maturity, in XLM. */
  maturity_value: number;
  maturity_date: string;
  /** Yield the invoice was issued at, shown beside the implied yield for comparison. */
  original_yield_percentage?: number | null;
  seller: string | null;
  status: "active" | "sold" | "cancelled";
  /** When the listing was created; present on newer responses. */
  listed_at?: string;
}

/* ─── Fee schedule (#440) ───────────────────────────────────────────────── */

export type InvoiceRiskType =
  | "funding_risk"
  | "late_payment"
  | "default_proximity";

export async function fetchPlatformActivity(
  limit = 20,
): Promise<PlatformActivityEvent[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  const res = await fetch(`${API_BASE}/activity?${params}`);
  if (!res.ok) throw new Error("Failed to fetch platform activity");
  const payload = await res.json();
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

function normalizePlatformActivityEvent(
  input: unknown,
): PlatformActivityEvent {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id", "event_id", "eventId"]),
    type: normalizePlatformActivityType(
      firstDefined(raw, ["type", "event_type", "eventType"]),
    ),
    invoice_id: stringField(raw, ["invoice_id", "invoiceId", "invoice"]),
    title: stringField(raw, ["title", "invoice_title", "description"]),
    amount: optionalNumberField(raw, ["amount"]),
    created_at: stringField(raw, ["created_at", "createdAt", "timestamp"]),
  };
}

function normalizePlatformActivityType(
  input: unknown,
): PlatformActivityEventType {
  const v = stringFrom(input).toLowerCase();
  const known = PLATFORM_ACTIVITY_TYPES.find((option) => option === v);
  if (known) return known;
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

// ---------------------------------------------------------------------------
// Maturity extension proposals
