import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, booleanField, enumField, nullableNumberField, numberField, stringField } from "@/lib/unknown";
import { ApiNotFoundError, readErrorMessage } from "./errors";
import type { Invoice, InvoiceDetail, InvoicesResponse } from "./types";

/**
 * One row from the on-chain watchlist registry (#474).
 *
 * The registry contract keys entries by investor address; the backend indexes
 * it and exposes it over HTTP, which is why the address is an explicit input
 * to every call below rather than being inferred from a session.
 */
export interface WatchlistRegistryEntry {
  invoice_id: string;
  added_at: string;
  /** Status the investor last acknowledged for this invoice. */
  last_seen_status?: Invoice["status"] | null;
  /** When the registry observed the invoice's most recent transition. */
  last_state_change_at?: string | null;
}

export interface WatchlistRegistryResponse {
  items: WatchlistRegistryEntry[];
}

export async function fetchInvoices(
  cursor?: string,
  paramsObj?: Record<string, string>,
): Promise<InvoicesResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (paramsObj) {
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
  }
  const res = await fetch(`${API_BASE}/invoices?${params}`);
  if (!res.ok) throw new Error("Failed to fetch invoices");
  return res.json();
}

export async function fetchInvoiceDetail(id: string): Promise<InvoiceDetail> {
  const res = await fetch(`${API_BASE}/invoices/${id}`);
  if (res.status === 404) throw new ApiNotFoundError("Invoice not found");
  if (!res.ok) throw new Error("Failed to fetch invoice detail");
  return res.json();
}

export interface PublishInvoiceInput {
  title: string;
  description: string;
  faceValue: number;
  fundingDeadline: string;
  documentCid: string;
  /** Optional recurring-client fields saved in invoice templates (#609). */
  debtor?: string;
  terms?: string;
}

export interface PublishInvoiceResult {
  id: string;
}

export async function publishInvoice(
  input: PublishInvoiceInput,
  token?: string,
): Promise<PublishInvoiceResult> {
  const res = await fetch(`${API_BASE}/invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to publish invoice");
  return res.json();
}

export interface UpdateInvoiceInput {
  title?: string;
  description?: string;
  faceValue?: number;
  fundingDeadline?: string;
  documentCid?: string;
}

/** Partial update of a draft invoice from the edit form. */
export async function updateInvoice(
  invoiceId: string,
  input: UpdateInvoiceInput,
  token?: string,
): Promise<InvoiceDetail> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) throw new Error("Failed to update invoice");
  return res.json();
}

export interface InvoiceReturnRow {
  investor_wallet: string;
  /** Share of the invoice principal, in percent (0–100). */
  share_percentage: number;
  principal_invested: number;
  return_amount: number;
  net_profit: number;
}

export interface InvoiceReturnsResponse {
  invoice_id: string;
  /** Backend calculation method the frontend must mirror in tooltips. */
  calculation: "floor_division" | string;
  settled_at: string;
  total_return_amount: number;
  returns: InvoiceReturnRow[];
}

export async function fetchInvoiceReturns(
  invoiceId: string,
): Promise<InvoiceReturnsResponse> {
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/returns`);
  if (!res.ok) throw new Error("Failed to fetch invoice returns");
  return res.json();
}

/* ─── Interim (partial) settlement payments (issue #478) ─────────────────── */

/** One instalment the issuer has paid against a funded invoice. */
export interface InterimPayment {
  id: string;
  amount: number;
  /** ISO 8601 timestamp of the payment. */
  paid_at: string;
  tx_hash?: string | null;
  /** Contract flag on the payment that closes the invoice. */
  is_final?: boolean | null;
}

export interface InterimPaymentsResponse {
  invoice_id: string;
  /** Total amount the issuer is expected to repay. */
  total_due: number;
  /** Oldest first, as returned by the contract. */
  payments: InterimPayment[];
}

/**
 * Read-only `get_interim_payments` contract query: every instalment the issuer
 * has made against a funded invoice. The backend indexes the contract, so the
 * invoice id is the only input.
 */
export async function fetchInterimPayments(
  invoiceId: string,
): Promise<InterimPaymentsResponse> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/interim-payments`,
  );
  if (!res.ok) throw new Error("Failed to fetch interim payments");
  return res.json();
}

export const ANNOUNCEMENT_CATEGORIES = [
  "update",
  "milestone",
  "warning",
  "event",
] as const;

export interface BuyFractionInput {
  listingId: string;
  /** Number of fractions to purchase. */
  quantity: number;
}

export async function deleteDraftInvoice(
  id: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/invoices/${id}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to delete draft invoice");
  return res.json();
}

export interface InvoiceYieldVesting {
  invoice_id: string;
  invoice_title: string;
  total_yield: number;
  claimed_yield: number;
  tranches: YieldTranche[];
}

export async function submitDraftInvoice(
  id: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/invoices/${id}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
  });
  if (!res.ok) throw new Error("Failed to submit invoice for review");
  return res.json();
}

export async function uploadDocumentToIpfs(
  file: File,
  token?: string,
): Promise<IpfsUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/ipfs/upload`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  if (!res.ok) throw new Error("Document upload failed");
  return res.json();
}

export interface YieldTranche {
  id: string;
  invoice_id: string;
  invoice_title: string;
  tranche_index: number;
  total_tranches: number;
  total_yield: number;
  amount: number;
  claimed: boolean;
  release_timestamp: string;
}

export interface ClaimTrancheResult {
  success: boolean;
  transaction_hash?: string;
  claimed_amount: number;
}

export interface DefaultResolutionHolder {
  address: string;
  investment_amount: number;
  recovery_amount: number;
  recovery_paid: boolean;
}

export interface ReputationScoreHistoryPoint {
  date: string;
  score: number;
}

export interface IpfsUploadResult {
  cid: string;
  url: string;
}

export interface CreatorProfileStats {
  total_invoices: number;
  total_funded: number;
  settlement_success_rate: number;
}

export const INVOICE_LEADERBOARD_METRICS = [
  "yield_rate",
  "settlement_speed",
  "issuer_reputation",
] as const;

/** On-chain cover state for one invoice, as read by the contract service. */
export interface InvoiceCover {
  invoice_id: string;
  /** Total XLM staked by underwriters against this invoice. */
  staked: number;
  /** Maximum cover the invoice accepts (the cap). */
  max_cover: number;
  /** Cover still available to stake: `max_cover - staked`, never negative. */
  remaining_capacity: number;
  /** Annualised premium paid to underwriters, as a percentage (e.g. 4.5). */
  premium_rate: number;
  /** Cover consumed to absorb a default; 0 unless the invoice defaulted. */
  loss_absorbed: number;
  /** The requesting wallet's own stake, when a wallet was supplied. */
  user_stake: number;
  /** Whether the requesting wallet has already released its stake. */
  user_released: boolean;
}

export type UnderwritingPositionStatus =
  | "active"
  | "claimable"
  | "released"
  | "absorbed";

export interface UnderwritingPosition {
  invoice_id: string;
  invoice_title: string;
  staked: number;
  premium_rate: number;
  premium_earned: number;
  loss_absorbed: number;
  status: UnderwritingPositionStatus;
}

export function normalizeInvoiceCover(
  input: unknown,
  invoiceId: string,
): InvoiceCover {
  const raw = asRecord(input);
  const staked = Math.max(0, numberField(raw, ["staked", "staked_amount"]));
  const maxCover = Math.max(0, numberField(raw, ["max_cover", "cover_cap"]));
  const remainingCapacity = nullableNumberField(raw, ["remaining_capacity"]);
  const remaining =
    remainingCapacity !== null
      ? Math.max(0, remainingCapacity)
      : Math.max(0, maxCover - staked);
  return {
    invoice_id: stringField(raw, ["invoice_id"], invoiceId),
    staked,
    max_cover: maxCover,
    remaining_capacity: remaining,
    premium_rate: Math.max(0, numberField(raw, ["premium_rate"])),
    loss_absorbed: Math.max(0, numberField(raw, ["loss_absorbed"])),
    user_stake: Math.max(0, numberField(raw, ["user_stake"])),
    user_released: booleanField(raw, ["user_released"]),
  };
}

export async function fetchInvoiceCover(
  invoiceId: string,
  wallet?: string | null,
): Promise<InvoiceCover> {
  const query = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/underwriting${query}`,
  );
  if (!res.ok) throw new Error("Failed to fetch invoice cover");
  return normalizeInvoiceCover(await res.json(), invoiceId);
}

export async function stakeInvoiceCover(
  invoiceId: string,
  wallet: string,
  amount: number,
  token?: string,
): Promise<{ tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/underwriting/stake`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ wallet, amount }),
    },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to stake cover"));
  return res.json().catch(() => ({}));
}

export async function releaseInvoiceCover(
  invoiceId: string,
  wallet: string,
  token?: string,
): Promise<{ tx_hash?: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/underwriting/release`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ wallet }),
    },
  );
  if (!res.ok) throw new Error(await readErrorMessage(res, "Failed to release stake"));
  return res.json().catch(() => ({}));
}

export async function fetchUnderwritingPositions(
  wallet: string,
): Promise<UnderwritingPosition[]> {
  const res = await fetch(
    `${API_BASE}/underwriting/positions?wallet=${encodeURIComponent(wallet)}`,
  );
  if (!res.ok) throw new Error("Failed to fetch underwriting positions");
  const raw: unknown = await res.json();
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : arrayField(asRecord(raw), ["positions"]);
  return rows.map((entry) => {
    const row = asRecord(entry);
    const invoiceId = stringField(row, ["invoice_id"]);
    return {
      invoice_id: invoiceId,
      invoice_title: stringField(row, ["invoice_title"], invoiceId),
      staked: numberField(row, ["staked"]),
      premium_rate: numberField(row, ["premium_rate"]),
      premium_earned: numberField(row, ["premium_earned"]),
      loss_absorbed: numberField(row, ["loss_absorbed"]),
      status: enumField(
        row,
        ["status"],
        ["active", "claimable", "released", "absorbed"] as const,
        "active",
      ),
    };
  });
}

// ---------------------------------------------------------------------------
// Operator approvals for delegated payout claims (#591)
