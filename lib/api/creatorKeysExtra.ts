import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, booleanField, enumField, firstDefined, isRecord, nullableNumberField, nullableStringField, numberField, optionalStringField, recordField, stringField } from "@/lib/unknown";
import type { WhitelistStatus } from "./creatorKeys";
import { readErrorMessage } from "./errors";
import type { CreatorProfileStats } from "./invoices";
import { INVOICE_STATUSES } from "./types";
import type { Invoice } from "./types";
import type { WhitelistEntry, WhitelistResponse } from "./wallet";

function normalizeWhitelistStatus(input: unknown): WhitelistStatus {
  const raw = asRecord(input);
  return {
    whitelist_enabled: booleanField(raw, [
      "whitelist_enabled",
      "whitelistEnabled",
    ]),
    is_approved: booleanField(raw, ["is_approved", "isApproved"]),
  };
}

export async function fetchKeyWhitelistStatus(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<WhitelistStatus> {
  const params = new URLSearchParams({ wallet: walletAddress });
  const res = await fetch(`${API_BASE}/keys/${keyId}/whitelist?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch whitelist status");
  return normalizeWhitelistStatus(await res.json());
}

function normalizeWhitelistEntry(input: unknown): WhitelistEntry {
  if (typeof input === "string") return { address: input };
  const raw = asRecord(input);
  return {
    address: stringField(raw, ["address", "wallet"]),
    addedAt: optionalStringField(raw, ["addedAt", "added_at"]),
  };
}

export async function fetchKeyWhitelist(
  keyId: string,
  cursor?: string,
  token?: string,
): Promise<WhitelistResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch whitelist");

  const payload = await res.json();
  const entries = Array.isArray(payload)
    ? payload
    : (payload.entries ?? payload.addresses ?? []);

  return {
    entries: entries.map(normalizeWhitelistEntry),
    whitelist_enabled:
      payload.whitelist_enabled ?? payload.whitelistEnabled ?? false,
    has_more: payload.has_more ?? payload.hasMore ?? false,
    next_cursor: payload.next_cursor ?? payload.nextCursor ?? null,
  };
}

export async function addWhitelistAddress(
  keyId: string,
  address: string,
  token?: string,
): Promise<WhitelistEntry> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist/add`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to add address to whitelist");
  return normalizeWhitelistEntry(await res.json());
}

export async function removeWhitelistAddress(
  keyId: string,
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist/remove`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to remove address from whitelist");
  return res.json();
}

export async function updateWhitelistMode(
  keyId: string,
  enabled: boolean,
  token?: string,
): Promise<{ whitelist_enabled: boolean }> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/whitelist/mode`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ enabled }),
  });
  if (!res.ok) throw new Error("Failed to update whitelist mode");

  const payload = await res.json();
  return {
    whitelist_enabled:
      payload.whitelist_enabled ?? payload.whitelistEnabled ?? enabled,
  };
}

export type KeyTradingStatus = "active" | "pause_pending" | "paused";

export interface PauseProposal {
  keyId: string;
  proposedBy: string;
  proposedAt: string;
}

export interface AdminKeyControl {
  keyId: string;
  keyTitle: string;
  tradingStatus: KeyTradingStatus;
  pendingProposal: PauseProposal | null;
}

export interface AdminKeyControlsResponse {
  keys: AdminKeyControl[];
}

function normalizePauseProposal(
  input: unknown,
  keyId: string,
): PauseProposal | null {
  if (!isRecord(input)) return null;
  return {
    keyId: stringField(input, ["keyId", "key_id"], keyId),
    proposedBy: stringField(input, ["proposedBy", "proposed_by", "proposer"]),
    proposedAt: stringField(input, ["proposedAt", "proposed_at", "created_at"]),
  };
}

function normalizeAdminKeyControl(input: unknown): AdminKeyControl {
  const raw = asRecord(input);
  const keyId = stringField(raw, ["keyId", "key_id", "id"]);
  const pendingProposal = normalizePauseProposal(
    firstDefined(raw, ["pendingProposal", "pending_proposal", "pause_proposal"]),
    keyId,
  );
  const rawStatus = stringField(raw, [
    "tradingStatus",
    "trading_status",
    "status",
  ]).toLowerCase();

  const tradingStatus: KeyTradingStatus =
    rawStatus === "paused"
      ? "paused"
      : pendingProposal
        ? "pause_pending"
        : "active";

  return {
    keyId,
    keyTitle: stringField(raw, ["keyTitle", "key_title", "title", "name"], keyId),
    tradingStatus,
    pendingProposal,
  };
}

export async function fetchAdminKeyControls(
  token?: string,
): Promise<AdminKeyControlsResponse> {
  const res = await fetch(`${API_BASE}/admin/keys`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch trading controls");

  const payload = await res.json();
  const keys = Array.isArray(payload) ? payload : (payload.keys ?? []);

  return { keys: keys.map(normalizeAdminKeyControl) };
}

export async function proposeKeyPause(
  keyId: string,
  token?: string,
): Promise<AdminKeyControl> {
  const res = await fetch(`${API_BASE}/admin/keys/${keyId}/pause/propose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to propose pause"));
  }
  return normalizeAdminKeyControl(await res.json());
}

export async function approveKeyPause(
  keyId: string,
  token?: string,
): Promise<AdminKeyControl> {
  const res = await fetch(`${API_BASE}/admin/keys/${keyId}/pause/approve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to approve pause"));
  }
  return normalizeAdminKeyControl(await res.json());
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
): Promise<SubscriptionStatus> {
  const params = new URLSearchParams({
    wallet: walletAddress,
  });

  const res = await fetch(`${API_BASE}/keys/${keyId}/subscription?${params}`, {
    headers: authHeaders(token),
  });

  if (!res.ok) throw new Error("Failed to fetch subscription status");

  const payload = await res.json();
  return {
    isSubscribed: payload.isSubscribed ?? payload.is_subscribed ?? false,
    keyBalance: payload.keyBalance ?? payload.key_balance ?? 0,
    minimumRequired: payload.minimumRequired ?? payload.minimum_required ?? 1,
    expiryDate: payload.expiryDate ?? payload.expiry_date ?? null,
  };
}

/* ─── Secondary market listings (#463) ──────────────────────────────────── */

export interface KeyReinvestmentSettings { enabled: boolean; defaultEnabled: boolean; }

export interface ReinvestmentPreview { expectedKeys: number; estimatedFee: number; distributionAmount: number; }

export async function fetchKeyReinvestmentSettings(keyId: string, token?: string): Promise<KeyReinvestmentSettings> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment`, { headers: authHeaders(token) });
  if (!res.ok) throw new Error("Failed to load reinvestment settings");
  return res.json();
}

export async function saveKeyReinvestmentSettings(keyId: string, input: KeyReinvestmentSettings, token?: string): Promise<KeyReinvestmentSettings> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment`, {
    method: "PUT", headers: { "Content-Type": "application/json", ...authHeaders(token) }, body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to save reinvestment settings");
  return res.json();
}

export async function previewDividendReinvestment(keyId: string, amount: number, token?: string): Promise<ReinvestmentPreview> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment/preview`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders(token) }, body: JSON.stringify({ amount }),
  });
  if (!res.ok) throw new Error("Could not preview dividend reinvestment");
  return res.json();
}

export async function confirmDividendReinvestment(keyId: string, amount: number, token?: string): Promise<{ success: boolean; availableAmount: number }> {
  const res = await fetch(`${API_BASE}/investor/keys/${encodeURIComponent(keyId)}/reinvestment/confirm`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders(token) }, body: JSON.stringify({ amount }),
  });
  if (!res.ok) throw new Error("Reinvestment failed; the dividend remains available as cash");
  return res.json();
}

/* ─── Restored exports lost in the 88e43dc merge ─────────────────────────── */

export async function fetchCreatorProfile(
  wallet: string,
  cursor?: string,
): Promise<CreatorProfileResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/creators/${wallet}?${params}`);
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Failed to fetch creator profile"),
    );
  }
  return normalizeCreatorProfile(await res.json());
}

export interface CreatorProfileResponse {
  wallet: string;
  display_name?: string | null;
  displayName?: string | null;
  joined_at: string;
  joinedAt?: string;
  kyc_verified: boolean;
  kycVerified?: boolean;
  stats: CreatorProfileStats;
  invoices: CreatorProfileInvoice[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface CreatorProfileInvoice {
  id: string;
  title: string;
  amount: number;
  funded_amount: number;
  status: Invoice["status"];
  created_at: string;
}

function normalizeCreatorProfileInvoice(
  input: unknown,
): CreatorProfileInvoice {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id"]),
    title: stringField(raw, ["title"]),
    amount: numberField(raw, ["amount"]),
    funded_amount: numberField(raw, ["funded_amount", "fundedAmount"]),
    status: enumField(raw, ["status"], INVOICE_STATUSES, "draft"),
    created_at: stringField(raw, ["created_at", "createdAt"]),
  };
}

function normalizeCreatorProfile(input: unknown): CreatorProfileResponse {
  const raw = asRecord(input);
  const stats = recordField(raw, ["stats"]) ?? {};
  return {
    wallet: stringField(raw, ["wallet", "address"]),
    display_name: nullableStringField(raw, ["display_name", "displayName"]),
    joined_at: stringField(raw, ["joined_at", "joinedAt", "created_at"]),
    kyc_verified: booleanField(raw, ["kyc_verified", "kycVerified"]),
    stats: {
      total_invoices:
        nullableNumberField(stats, ["total_invoices"]) ??
        numberField(raw, ["total_invoices"]),
      total_funded:
        nullableNumberField(stats, ["total_funded"]) ??
        numberField(raw, ["total_funded"]),
      settlement_success_rate:
        nullableNumberField(stats, ["settlement_success_rate"]) ??
        numberField(raw, ["settlement_success_rate"]),
    },
    invoices: arrayField(raw, ["invoices"]).map(
      normalizeCreatorProfileInvoice,
    ),
    has_more: booleanField(raw, ["has_more"]),
    next_cursor: nullableStringField(raw, ["next_cursor"]),
  };
}
