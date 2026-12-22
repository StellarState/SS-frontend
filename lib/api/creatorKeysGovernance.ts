import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, enumField, nullableStringField, numberField, optionalStringField, recordField, stringField } from "@/lib/unknown";
import { ApiForbiddenError } from "./errors";

export interface VestingSchedule {
  keyId: string;
  keyTitle?: string;
  totalKeys: number;
  vestedAmount: number;
  claimedAmount?: number;
  claimableAmount: number;
  startDate?: string | null;
  endDate?: string | null;
  vestingEndsAt?: string | null;
}

function normalizeVestingSchedule(
  input: unknown,
  keyId: string,
): VestingSchedule {
  const raw = asRecord(input);
  const endDate = nullableStringField(raw, ["endDate", "end_date"]);
  return {
    keyId: stringField(raw, ["keyId", "key_id"], keyId),
    keyTitle: optionalStringField(raw, ["keyTitle", "key_title"]),
    totalKeys: numberField(raw, ["totalKeys", "total_keys"]),
    vestedAmount: numberField(raw, ["vestedAmount", "vested_amount"]),
    claimedAmount: numberField(raw, ["claimedAmount", "claimed_amount"]),
    claimableAmount: numberField(raw, ["claimableAmount", "claimable_amount"]),
    startDate: nullableStringField(raw, ["startDate", "start_date"]),
    endDate,
    vestingEndsAt:
      nullableStringField(raw, ["vestingEndsAt", "vesting_ends_at"]) ?? endDate,
  };
}

export async function fetchVestingSchedule(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<VestingSchedule | null> {
  const res = await fetch(
    `${API_BASE}/vesting/${keyId}/${encodeURIComponent(walletAddress)}`,
    { headers: authHeaders(token) },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch vesting schedule");
  const payload = await res.json();
  if (!payload) return null;
  return normalizeVestingSchedule(payload, keyId);
}

export interface AuditLogEntry {
  id: string;
  actorWallet: string;
  actionType: string;
  targetId: string;
  createdAt: string;
  payload?: Record<string, unknown>;
}

export interface AuditLogResponse {
  entries: AuditLogEntry[];
  has_more: boolean;
  next_cursor: string | null;
}

function normalizeAuditLogEntry(input: unknown): AuditLogEntry {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id"]),
    actorWallet: stringField(raw, ["actorWallet", "actor_wallet"]),
    actionType: stringField(raw, ["actionType", "action_type"]),
    targetId: stringField(raw, ["targetId", "target_id"]),
    createdAt: stringField(raw, ["createdAt", "created_at"]),
    payload: recordField(raw, ["payload"]) ?? raw,
  };
}

export async function fetchAuditLog(
  cursor?: string,
  actionType?: string,
  token?: string,
): Promise<AuditLogResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (actionType) params.set("actionType", actionType);

  const res = await fetch(`${API_BASE}/admin/audit-log?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch audit log");
  const payload = await res.json();
  const entries = Array.isArray(payload) ? payload : (payload.entries ?? []);

  return {
    entries: entries.map(normalizeAuditLogEntry),
    has_more: payload.has_more ?? false,
    next_cursor: payload.next_cursor ?? null,
  };
}

export interface MonthlyRevenue {
  month: string;
  royaltyEarned: number;
}

export interface CreatorRevenue {
  totalRoyaltyEarned: number;
  buyRoyaltyEarned: number;
  sellRoyaltyEarned: number;
  tradeCount: number;
  monthlyBreakdown: MonthlyRevenue[];
}

function normalizeMonthlyRevenue(input: unknown): MonthlyRevenue {
  const raw = asRecord(input);
  return {
    month: stringField(raw, ["month", "period"]),
    royaltyEarned: numberField(raw, ["royaltyEarned", "royalty_earned"]),
  };
}

function normalizeCreatorRevenue(input: unknown): CreatorRevenue {
  const raw = asRecord(input);
  return {
    totalRoyaltyEarned: numberField(raw, [
      "totalRoyaltyEarned",
      "total_royalty_earned",
    ]),
    buyRoyaltyEarned: numberField(raw, [
      "buyRoyaltyEarned",
      "buy_royalty_earned",
    ]),
    sellRoyaltyEarned: numberField(raw, [
      "sellRoyaltyEarned",
      "sell_royalty_earned",
    ]),
    tradeCount: numberField(raw, ["tradeCount", "trade_count"]),
    monthlyBreakdown: arrayField(raw, [
      "monthlyBreakdown",
      "monthly_breakdown",
      "monthly",
    ]).map(normalizeMonthlyRevenue),
  };
}

export async function fetchCreatorRevenue(
  keyId: string,
  token?: string,
): Promise<CreatorRevenue> {
  const res = await fetch(`${API_BASE}/creator/${keyId}/revenue`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch creator revenue");
  return normalizeCreatorRevenue(await res.json());
}

export type TimelockProposalStatus = "pending" | "executed" | "cancelled";

export interface TimelockProposal {
  id: string;
  changeType: string;
  payload: Record<string, unknown>;
  proposedAt: string;
  executionNotBefore: string;
  status: TimelockProposalStatus;
  executedAt: string | null;
}

export interface TimelockProposalsResponse {
  proposals: TimelockProposal[];
}

const TIMELOCK_PROPOSAL_STATUSES: TimelockProposalStatus[] = [
  "pending",
  "executed",
  "cancelled",
];

function normalizeTimelockProposal(input: unknown): TimelockProposal {
  const raw = asRecord(input);
  const executedAt = nullableStringField(raw, ["executedAt", "executed_at"]);
  return {
    id: stringField(raw, ["id"]),
    changeType: stringField(raw, ["changeType", "change_type"]),
    payload: recordField(raw, ["payload"]) ?? {},
    proposedAt: stringField(raw, ["proposedAt", "proposed_at"]),
    executionNotBefore: stringField(raw, [
      "executionNotBefore",
      "execution_not_before",
    ]),
    status: enumField(
      raw,
      ["status"],
      TIMELOCK_PROPOSAL_STATUSES,
      executedAt ? "executed" : "pending",
    ),
    executedAt,
  };
}

export async function fetchTimelockProposals(
  token?: string,
): Promise<TimelockProposalsResponse> {
  const res = await fetch(`${API_BASE}/admin/timelock/proposals`, {
    headers: authHeaders(token),
  });
  if (res.status === 403) throw new ApiForbiddenError("Not a signer");
  if (!res.ok) throw new Error("Failed to fetch timelock proposals");
  const payload = await res.json();
  const proposals = Array.isArray(payload)
    ? payload
    : (payload.proposals ?? []);
  return { proposals: proposals.map(normalizeTimelockProposal) };
}

export async function executeTimelockProposal(
  proposalId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/admin/timelock/proposals/${proposalId}/execute`,
    {
      method: "POST",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) throw new Error("Failed to execute timelock proposal");
  return res.json();
}

export async function cancelTimelockProposal(
  proposalId: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/admin/timelock/proposals/${proposalId}/cancel`,
    {
      method: "POST",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) throw new Error("Failed to cancel timelock proposal");
  return res.json();
}

export interface DividendDistributionResult {
  totalDistributed: number;
  perKeyAmount: number;
  holderCount: number;
}

function normalizeDividendResult(
  input: unknown,
  fallbackAmount: number,
): DividendDistributionResult {
  const raw = asRecord(input);
  return {
    totalDistributed: numberField(
      raw,
      ["totalDistributed", "total_distributed"],
      fallbackAmount,
    ),
    perKeyAmount: numberField(raw, ["perKeyAmount", "per_key_amount"]),
    holderCount: numberField(raw, ["holderCount", "holder_count"]),
  };
}

export async function distributeDividend(
  keyId: string,
  amount: number,
  walletAddress: string,
  token?: string,
): Promise<DividendDistributionResult> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/distribute-dividend`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ amount, wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Dividend distribution failed");
  return normalizeDividendResult(await res.json(), amount);
}
