/** Domain API client: admin (#864). */

import { ApiError, ApiForbiddenError, apiClient } from "./shared";
import type { VaultReconciliationData } from "@/lib/analytics/vaultReconciliation";
import { normalizeKycStatus, type KycStatus } from "./kyc";

async function handleForbidden<T>(
  promise: Promise<T>,
  message?: string,
): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      throw new ApiForbiddenError(message);
    }
    throw error;
  }
}

export interface AdminInvoiceRow {
  invoiceId: string;
  sellerName: string;
  faceValue: number;
  submittedAt: string;
  documentUrl?: string;
  status: string;
}

export interface AdminInvoicesResponse {
  invoices: AdminInvoiceRow[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchAdminInvoices(
  status = "pending",
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<AdminInvoicesResponse> {
  const params = new URLSearchParams({ status });
  if (cursor) params.set("cursor", cursor);
  return apiClient.get<AdminInvoicesResponse>(`/admin/invoices?${params}`, {
    token,
    signal,
  });
}

export async function approveAdminInvoice(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/invoices/${invoiceId}/approve`,
    undefined,
    { token },
  );
}

// ??? Settlement multi-sig (issue #118) ??????????????????????????????????????
//
// Two admins must act to settle a funded invoice: one proposes a repayment
// amount, a second (different) admin approves and executes it.

export interface SettlementProposal {
  id: string;
  amount: number;
  proposed_by: string;
  proposed_at: string;
}

export interface SettlementInvoiceRow {
  invoice_id: string;
  title: string;
  face_value: number;
  seller: string;
  proposal: SettlementProposal | null;
}

export interface SettlementsResponse {
  invoices: SettlementInvoiceRow[];
  has_more: boolean;
  next_cursor: string | null;
}

/** Lists funded invoices awaiting settlement, each annotated with its open
 * proposal (if any) so the UI doesn't need one request per invoice. */
export async function fetchSettlements(
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<SettlementsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  return apiClient.get(`/admin/settlements?${params}`, { token: token, signal });
}

export async function proposeSettlement(
  invoiceId: string,
  amount: number,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/admin/invoices/${invoiceId}/settlement/propose`, { amount }, { token: token });
}

/** Approves and executes a pending settlement proposal. The backend is the
 * source of truth for the "not your own proposal" rule ? a 403 here (e.g.
 * the proposing admin retrying via another tab) surfaces as this error. */
export async function approveSettlement(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return handleForbidden(
    apiClient.post<{ success: boolean }>(
      `/admin/invoices/${invoiceId}/settlement/approve`,
      undefined,
      { token },
    ),
    "Cannot approve your own settlement proposal",
  );
}

export async function rejectAdminInvoice(
  invoiceId: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/invoices/${invoiceId}/reject`,
    { reason },
    { token },
  );
}

/* ─── Admin review queue + classification (issues #384, #468) ───────────── */

export interface PendingInvoice {
  id: string;
  title: string;
  seller: string;
  face_value: number;
  submission_date: string;
  status: string;
  document_url?: string;
  /** Sector assigned by an admin; required before approval (#468). */
  category?: string | null;
  /** Risk tier assigned by an admin; required before approval (#468). */
  risk_tier?: string | null;
}

export interface ReviewedInvoice {
  id: string;
  title: string;
  face_value: number;
  reviewed_at: string;
  rejection_reason?: string | null;
  category?: string | null;
  risk_tier?: string | null;
}

export interface ReviewedInvoicesResponse {
  invoices: ReviewedInvoice[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface InvoiceClassification {
  category: string;
  risk_tier: string;
}

/** Invoices waiting for an admin decision. Accepts a bare array or `{ invoices }`. */
export async function fetchPendingInvoices(
  token?: string,
  signal?: AbortSignal,): Promise<PendingInvoice[]> {
  const params = new URLSearchParams({ status: "pending_review" });
  const payload = await apiClient.get<any>(`/admin/invoices?${params}`, { token: token, signal });
  return Array.isArray(payload) ? payload : (payload.invoices ?? []);
}

export async function fetchReviewedInvoices(
  status: "approved" | "rejected",
  cursor?: string,
  token?: string,
  signal?: AbortSignal,): Promise<ReviewedInvoicesResponse> {
  const params = new URLSearchParams({ status });
  if (cursor) params.set("cursor", cursor);
  return apiClient.get(`/admin/invoices?${params}`, { token: token, signal });
}

export async function approveInvoice(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return approveAdminInvoice(invoiceId, token);
}

export async function rejectInvoice(
  invoiceId: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  return rejectAdminInvoice(invoiceId, reason, token);
}

/** Saves the admin-assigned category and risk tier for a pending invoice (#468). */
export async function assignInvoiceClassification(
  invoiceId: string,
  classification: InvoiceClassification,
  token?: string,
): Promise<InvoiceClassification> {
  const payload = await handleForbidden(
    apiClient.patch<Partial<InvoiceClassification>>(
      `/admin/invoices/${encodeURIComponent(invoiceId)}/classification`,
      classification,
      { token },
    ),
    "Admin access required",
  );
  return {
    category: payload?.category ?? classification.category,
    risk_tier: payload?.risk_tier ?? classification.risk_tier,
  };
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

function normalizeAuditLogEntry(raw: any): AuditLogEntry {
  return {
    id: raw.id,
    actorWallet: raw.actorWallet ?? raw.actor_wallet ?? "",
    actionType: raw.actionType ?? raw.action_type ?? "",
    targetId: raw.targetId ?? raw.target_id ?? "",
    createdAt: raw.createdAt ?? raw.created_at ?? "",
    payload: raw.payload ?? raw,
  };
}

export async function fetchAuditLog(
  cursor?: string,
  actionType?: string,
  token?: string,
  signal?: AbortSignal,): Promise<AuditLogResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (actionType) params.set("actionType", actionType);

  const payload = await apiClient.get<any>(`/admin/audit-log?${params}`, { token: token, signal });
  const entries = Array.isArray(payload) ? payload : (payload.entries ?? []);

  return {
    entries: entries.map(normalizeAuditLogEntry),
    has_more: payload.has_more ?? false,
    next_cursor: payload.next_cursor ?? null,
  };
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

function normalizeTimelockProposal(raw: any): TimelockProposal {
  const rawStatus =
    raw.status ?? (raw.executedAt || raw.executed_at ? "executed" : "pending");

  return {
    id: raw.id,
    changeType: raw.changeType ?? raw.change_type ?? "",
    payload: raw.payload ?? {},
    proposedAt: raw.proposedAt ?? raw.proposed_at ?? "",
    executionNotBefore:
      raw.executionNotBefore ?? raw.execution_not_before ?? "",
    status: rawStatus as TimelockProposalStatus,
    executedAt: raw.executedAt ?? raw.executed_at ?? null,
  };
}

export async function fetchTimelockProposals(
  token?: string,
  signal?: AbortSignal,
): Promise<TimelockProposalsResponse> {
  const payload = await handleForbidden(
    apiClient.get<any>("/admin/timelock/proposals", { token, signal }),
    "Not a signer",
  );
  const proposals = Array.isArray(payload)
    ? payload
    : (payload.proposals ?? []);
  return { proposals: proposals.map(normalizeTimelockProposal) };
}

export async function executeTimelockProposal(
  proposalId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/timelock/proposals/${proposalId}/execute`,
    undefined,
    { token },
  );
}

export async function cancelTimelockProposal(
  proposalId: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/timelock/proposals/${proposalId}/cancel`,
    undefined,
    { token },
  );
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

function normalizePauseProposal(raw: any, keyId: string): PauseProposal | null {
  if (!raw) return null;
  return {
    keyId: raw.keyId ?? raw.key_id ?? keyId,
    proposedBy: raw.proposedBy ?? raw.proposed_by ?? raw.proposer ?? "",
    proposedAt: raw.proposedAt ?? raw.proposed_at ?? raw.created_at ?? "",
  };
}

function normalizeAdminKeyControl(raw: any): AdminKeyControl {
  const keyId = raw.keyId ?? raw.key_id ?? raw.id ?? "";
  const pendingProposal = normalizePauseProposal(
    raw.pendingProposal ?? raw.pending_proposal ?? raw.pause_proposal,
    keyId,
  );
  const rawStatus = String(
    raw.tradingStatus ?? raw.trading_status ?? raw.status ?? "",
  ).toLowerCase();

  const tradingStatus: KeyTradingStatus =
    rawStatus === "paused"
      ? "paused"
      : pendingProposal
        ? "pause_pending"
        : "active";

  return {
    keyId,
    keyTitle: raw.keyTitle ?? raw.key_title ?? raw.title ?? raw.name ?? keyId,
    tradingStatus,
    pendingProposal,
  };
}

export async function fetchAdminKeyControls(
  token?: string,
  signal?: AbortSignal,): Promise<AdminKeyControlsResponse> {
  const payload = await apiClient.get<any>(`/admin/keys`, { token: token, signal });
  const keys = Array.isArray(payload) ? payload : (payload.keys ?? []);

  return { keys: keys.map(normalizeAdminKeyControl) };
}

export async function proposeKeyPause(
  keyId: string,
  token?: string,
): Promise<AdminKeyControl> {
  return normalizeAdminKeyControl(
    await apiClient.post<any>(`/admin/keys/${keyId}/pause/propose`, undefined, {
      token,
    }),
  );
}

export async function approveKeyPause(
  keyId: string,
  token?: string,
): Promise<AdminKeyControl> {
  return normalizeAdminKeyControl(
    await apiClient.post<any>(`/admin/keys/${keyId}/pause/approve`, undefined, {
      token,
    }),
  );
}

/* ─── Fee schedule (#440) ───────────────────────────────────────────────── */

export type FeeType =
  | "investment_fee"
  | "secondary_market_fee"
  | "settlement_fee"
  | "early_exit_penalty";

export interface FeeScheduleItem {
  fee_type: FeeType;
  label: string;
  rate_percentage: number;
  when_applies: string;
  applies_to: "investor" | "issuer" | "both";
  /** Optional explanatory copy shown on the fee schedule page. */
  description?: string;
}

export interface FeeScheduleResponse {
  fees: FeeScheduleItem[];
  last_updated: string;
}

export interface IndustryBenchmark {
  platform: string;
  investment_fee: number;
  secondary_market_fee: number;
  settlement_fee: number;
  early_exit_penalty: number;
  source: string;
  source_url?: string;
}

/**
 * Competitor fee benchmarks for the fees page comparison table. Left empty
 * until each row is backed by a cited source; never fill it with guessed rates.
 */
export const INDUSTRY_BENCHMARKS: IndustryBenchmark[] = [];

export interface FeeChangeInput {
  fee_type: FeeType;
  rate_percentage: number;
}

export interface FeeChangeLogEntry {
  id: string;
  actor: string;
  fee_type: FeeType;
  old_rate_percentage: number;
  new_rate_percentage: number;
  changed_at: string;
}

export async function fetchFeeSchedule(signal?: AbortSignal): Promise<FeeScheduleResponse> {
  return apiClient.get(`/fees`, { signal });
}

export async function updateFeeSchedule(
  changes: FeeChangeInput[],
  token?: string,
): Promise<FeeScheduleResponse> {
  return handleForbidden(
    apiClient.put<FeeScheduleResponse>(
      "/admin/fees",
      { changes },
      { token },
    ),
  );
}

export async function fetchFeeChangeHistory(
  token?: string,
  signal?: AbortSignal,
): Promise<FeeChangeLogEntry[]> {
  return handleForbidden(
    apiClient.get<FeeChangeLogEntry[]>("/admin/fees/history", {
      token,
      signal,
    }),
  );
}

/**
 * Fetches public fee history showing the last 5 rate changes.
 * This is the public endpoint that doesn't require admin authentication (#466).
 */
export async function fetchPublicFeeHistory(
  signal?: AbortSignal,
): Promise<FeeChangeLogEntry[]> {
  return apiClient.get(`/fees/history`, { signal });
}

export interface ContractVersion {
  name: string;
  current_version: string;
  address: string;
  last_upgraded_at: string;
  compatibility_status: "current" | "outdated";
}

export interface ContractUpgrade {
  id: string;
  contract_name: string;
  from_version: string;
  to_version: string;
  upgraded_at: string;
}

export interface ContractRegistryResponse {
  contracts: ContractVersion[];
  recent_upgrades: ContractUpgrade[];
}

export async function fetchContractRegistry(
  token?: string,
  signal?: AbortSignal,
): Promise<ContractRegistryResponse> {
  return handleForbidden(
    apiClient.get<ContractRegistryResponse>("/admin/contracts", {
      token,
      signal,
    }),
  );
}

// ─── Pending timelock changes (#492) ─────────────────────────────────────

export interface PendingTimelockChange {
  id: string;
  parameter: string;
  current_value: string;
  proposed_value: string;
  /** ISO timestamp at which the change can be executed. */
  eta: string;
}

export async function fetchPendingTimelockChanges(
  signal?: AbortSignal,
): Promise<PendingTimelockChange[]> {
  const payload = await apiClient.get<any>(`/governance/timelock/pending`, { signal });
  const changes = Array.isArray(payload) ? payload : (payload?.changes ?? []);
  return changes.map((c: any) => ({
    id: String(c.id),
    parameter: String(c.parameter),
    current_value: String(c.current_value ?? c.currentValue ?? "—"),
    proposed_value: String(c.proposed_value ?? c.proposedValue ?? "—"),
    eta: String(c.eta),
  }));
}

export type AdminUserRole = "user" | "seller" | "admin";

export interface AdminUserRow {
  wallet: string;
  role: AdminUserRole;
  suspended: boolean;
  joined_at: string;
}

export interface AdminUserRowExtended extends AdminUserRow {
  email: string;
  kyc_status: KycStatus;
  kyc_submitted_at?: string;
  accreditation_tier: "unaccredited" | "accredited" | "qualified";
  flagged: boolean;
  flag_reason?: string;
}

export interface DefaultResolution {
  invoice_id: string;
  invoice_title: string;
  declaration_date: string;
  collateral_forfeited: number;
  total_recovery_distributed: number;
  recovery_distribution_pending: boolean;
  holders: DefaultResolutionHolder[];
  dispute_form_url: string;
}

export interface FeeTierInfo {
  fee_percentage: number;
  tier_label: string;
  volume_24h: number;
  tiers: FeeTierEntry[];
  is_lowest_tier: boolean;
}

export async function fetchAdminUsers(
  search = "",
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<AdminUsersResponse> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (cursor) params.set("cursor", cursor);

  return apiClient.get<AdminUsersResponse>(`/admin/users?${params}`, {
    token,
    signal,
  });
}

export async function fetchDefaultResolution(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<DefaultResolution> {
  return apiClient.get(`/invoices/${encodeURIComponent(invoiceId)}/default-resolution`, { signal });
}

export async function fetchFeeTier(
  signal?: AbortSignal,
): Promise<FeeTierInfo> {
  return normalizeFeeTierInfo(await apiClient.get<any>(`/protocol/fee-tier`, { signal }));
}

export async function flagUser(
  wallet: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/users/${wallet}/flag`,
    { reason },
    { token },
  );
}

export function normalizeAdminUsersExtendedResponse(
  raw: any,
): AdminUsersExtendedResponse {
  const list = Array.isArray(raw) ? raw : (raw?.users ?? []);
  return {
    users: (Array.isArray(list) ? list : []).map(normalizeAdminUserRowExtended),
    has_more: Boolean(raw?.has_more ?? false),
    next_cursor: raw?.next_cursor ?? null,
  };
}

export async function suspendAdminUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/users/${wallet}/suspend`,
    undefined,
    { token },
  );
}

export async function unflagUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/users/${wallet}/unflag`,
    undefined,
    { token },
  );
}

export async function unsuspendAdminUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/admin/users/${wallet}/unsuspend`,
    undefined,
    { token },
  );
}

export async function updateAdminUserRole(
  wallet: string,
  role: AdminUserRole,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.patch<{ success: boolean }>(
    `/admin/users/${wallet}/role`,
    { role },
    { token },
  );
}

export interface DefaultResolutionHolder {
  address: string;
  investment_amount: number;
  recovery_amount: number;
  recovery_paid: boolean;
}

export interface FeeTierEntry {
  tier: string;
  min_volume: number;
  fee_percentage: number;
}

export interface AdminUsersResponse {
  users: AdminUserRow[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface AdminUsersExtendedResponse {
  users: AdminUserRowExtended[];
  has_more: boolean;
  next_cursor: string | null;
}

export function normalizeAdminUserRowExtended(raw: any): AdminUserRowExtended {
  const accreditation = String(
    raw.accreditation_tier ?? raw.accreditationTier ?? "unaccredited",
  ).toLowerCase();
  const flagged = Boolean(
    raw.flagged ?? raw.is_flagged ?? raw.isFlagged ?? false,
  );

  return {
    wallet: String(raw.wallet ?? raw.address ?? ""),
    role: (raw.role ?? "user") as AdminUserRole,
    suspended: Boolean(raw.suspended ?? false),
    joined_at: String(raw.joined_at ?? raw.joinedAt ?? raw.created_at ?? ""),
    email: String(raw.email ?? ""),
    kyc_status: flagged
      ? "flagged"
      : normalizeKycStatus(raw.kyc_status ?? raw.kycStatus),
    kyc_submitted_at:
      raw.kyc_submitted_at ??
      raw.kycSubmittedAt ??
      raw.submitted_at ??
      undefined,
    accreditation_tier: (ADMIN_USER_ACCREDITATION_TIERS as string[]).includes(
      accreditation,
    )
      ? (accreditation as AdminUserRowExtended["accreditation_tier"])
      : "unaccredited",
    flagged,
    flag_reason: raw.flag_reason ?? raw.flagReason ?? undefined,
  };
}

function normalizeFeeTierInfo(raw: any): FeeTierInfo {
  const tiers = Array.isArray(raw.tiers)
    ? raw.tiers.map(normalizeFeeTierEntry)
    : FEE_TIERS;
  const fee_percentage = Number(
    raw.fee_percentage ?? raw.feePercentage ?? raw.fee ?? 0,
  );
  const tier_label = String(raw.tier_label ?? raw.tierLabel ?? raw.tier ?? "");
  const volume_24h = Number(raw.volume_24h ?? raw.volume24h ?? raw.volume ?? 0);
  const lowestFee = Math.min(
    ...tiers.map((t: FeeTierEntry) => t.fee_percentage),
  );
  return {
    fee_percentage,
    tier_label,
    volume_24h,
    tiers,
    is_lowest_tier:
      typeof raw.is_lowest_tier === "boolean"
        ? raw.is_lowest_tier
        : fee_percentage <= lowestFee,
  };
}

const ADMIN_USER_ACCREDITATION_TIERS: AdminUserRowExtended["accreditation_tier"][] =
  ["unaccredited", "accredited", "qualified"];

function normalizeFeeTierEntry(raw: any): FeeTierEntry {
  return {
    tier: String(raw.tier ?? raw.label ?? raw.name ?? ""),
    min_volume: Number(raw.min_volume ?? raw.minVolume ?? raw.threshold ?? 0),
    fee_percentage: Number(
      raw.fee_percentage ?? raw.feePercentage ?? raw.fee ?? 0,
    ),
  };
}

export const FEE_TIERS: FeeTierEntry[] = [
  { tier: "Standard", min_volume: 0, fee_percentage: 2.5 },
  { tier: "Silver", min_volume: 100_000, fee_percentage: 2.0 },
  { tier: "Gold", min_volume: 500_000, fee_percentage: 1.5 },
  { tier: "Platinum", min_volume: 1_000_000, fee_percentage: 1.0 },
];

/* ─── V1 finance surfaces (#594, #595, #596) ────────────────────────────────
 *
 * The backend routes below are part of the documented frontend contract in
 * docs/FRONTEND_V1_SURFACES.md. Until they ship, callers receive a rejected
 * promise and render the documented unavailable state rather than fake data.
 */

export async function fetchVaultReconciliation(
  jwt?: string,
  signal?: AbortSignal,
): Promise<VaultReconciliationData> {
  return apiClient.get<VaultReconciliationData>("/admin/vaults/reconciliation", {
    token: jwt,
    signal,
  });
}
