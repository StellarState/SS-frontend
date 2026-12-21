/** Domain API client: keys (#864). */

import { API_BASE, ApiConflictError, apiClient, authHeaders, isNotFound } from "./shared";
import type { YieldTranche } from "./investments";

export interface PerformanceBond {
  amount: number;
  state: "staked" | "released" | "forfeited";
  maturity_milestone?: string | null;
  release_timestamp?: string | null;
  forfeiture_reason?: string | null;
}

export interface CreatorKeyDetail {
  id: string;
  title: string;
  creator_name: string;
  description?: string;
  price: number;
  holders_count: number;
  whitelist_enabled: boolean;
  holder_balance?: number;
  is_holder?: boolean;
  is_creator?: boolean;
  performance_bond?: PerformanceBond | null;
}

export interface GovernanceOption {
  label: string;
  vote_weight: number;
}

export interface GovernanceProposal {
  id: string;
  title: string;
  status: "active" | "closed";
  expires_at: string;
  snapshot_ledger?: number;
  user_voting_weight?: number;
  user_has_voted?: boolean;
  winning_option_index?: number;
  winning_option?: string;
  options: GovernanceOption[];
}

export interface GovernanceProposalsResponse {
  proposals: GovernanceProposal[];
}

export interface WhitelistStatus {
  whitelist_enabled: boolean;
  is_approved: boolean;
}

export interface KeySupply {
  circulatingSupply: number;
  supplyCap: number | null;
  remainingMintable: number;
}

function normalizeCreatorKeyDetail(raw: any): CreatorKeyDetail {
  return {
    id: raw.id,
    title: raw.title ?? raw.name,
    creator_name: raw.creator_name ?? raw.creatorName ?? raw.creator ?? "",
    description: raw.description,
    price: raw.price ?? 0,
    holders_count: raw.holders_count ?? raw.holdersCount ?? 0,
    whitelist_enabled: raw.whitelist_enabled ?? raw.whitelistEnabled ?? false,
    holder_balance: raw.holder_balance ?? raw.holderBalance,
    is_holder: raw.is_holder ?? raw.isHolder,
    is_creator: raw.is_creator ?? raw.isCreator,
    performance_bond: raw.performance_bond
      ? {
          amount: raw.performance_bond.amount ?? 0,
          state: raw.performance_bond.state ?? "staked",
          maturity_milestone: raw.performance_bond.maturity_milestone ?? null,
          release_timestamp: raw.performance_bond.release_timestamp ?? null,
          forfeiture_reason: raw.performance_bond.forfeiture_reason ?? null,
        }
      : null,
  };
}

function normalizeProposal(raw: any): GovernanceProposal {
  return {
    id: raw.id,
    title: raw.title,
    status: raw.status,
    expires_at: raw.expires_at ?? raw.expiresAt,
    snapshot_ledger: raw.snapshot_ledger ?? raw.snapshotLedger,
    user_voting_weight: raw.user_voting_weight ?? raw.userVotingWeight,
    user_has_voted: raw.user_has_voted ?? raw.userHasVoted,
    winning_option_index: raw.winning_option_index ?? raw.winningOptionIndex,
    winning_option: raw.winning_option ?? raw.winningOption,
    options: (raw.options ?? []).map((option: any) => ({
      label: option.label ?? option.title ?? option.name,
      vote_weight: option.vote_weight ?? option.voteWeight ?? option.votes ?? 0,
    })),
  };
}

function normalizeWhitelistStatus(raw: any): WhitelistStatus {
  return {
    whitelist_enabled: raw.whitelist_enabled ?? raw.whitelistEnabled ?? false,
    is_approved: raw.is_approved ?? raw.isApproved ?? false,
  };
}

function normalizeKeySupply(raw: any): KeySupply {
  const circulatingSupply =
    raw.circulatingSupply ?? raw.circulating_supply ?? raw.circulating ?? 0;
  const supplyCap = raw.supplyCap ?? raw.supply_cap ?? null;
  const remainingMintable =
    raw.remainingMintable ??
    raw.remaining_mintable ??
    (supplyCap === null ? 0 : Math.max(supplyCap - circulatingSupply, 0));

  return {
    circulatingSupply,
    supplyCap,
    remainingMintable,
  };
}

export async function fetchCreatorKeyDetail(
  keyId: string,
  token?: string,
  signal?: AbortSignal,): Promise<CreatorKeyDetail> {
  return normalizeCreatorKeyDetail(await apiClient.get<any>(`/keys/${keyId}`, { token: token, signal }));
}

export async function fetchKeyProposals(
  keyId: string,
  status: "active" | "closed",
  token?: string,
  signal?: AbortSignal,): Promise<GovernanceProposalsResponse> {
  const params = new URLSearchParams({ status });
  const payload = await apiClient.get<any>(`/keys/${keyId}/proposals?${params}`, { token: token, signal });
  const proposals = Array.isArray(payload)
    ? payload
    : (payload.proposals ?? []);
  return { proposals: proposals.map(normalizeProposal) };
}

export async function fetchKeyWhitelistStatus(
  keyId: string,
  walletAddress: string,
  token?: string,
  signal?: AbortSignal,): Promise<WhitelistStatus> {
  const params = new URLSearchParams({ wallet: walletAddress });
  return normalizeWhitelistStatus(await apiClient.get<any>(`/keys/${keyId}/whitelist?${params}`, { token: token, signal }));
}

export async function fetchKeySupply(
  keyId: string,
  token?: string,
  signal?: AbortSignal,): Promise<KeySupply> {
  return normalizeKeySupply(await apiClient.get<any>(`/keys/${keyId}/supply`, { token: token, signal }));
}

export async function buyCreatorKey(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/keys/${keyId}/buy`, { wallet: walletAddress }, { token: token });
}

export async function castGovernanceVote(
  keyId: string,
  proposalId: string,
  optionIndex: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/keys/${keyId}/proposals/${proposalId}/votes`, { optionIndex, wallet: walletAddress }, { token: token });
}

export interface BurnKeyResult {
  success: boolean;
  circulatingSupply: number | null;
}

export async function burnCreatorKey(
  keyId: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<BurnKeyResult> {
  const payload = await apiClient.post<any>(
    `/keys/${keyId}/burn`,
    { quantity, wallet: walletAddress },
    { token },
  );
  const circulatingSupply =
    payload?.circulatingSupply ??
    payload?.circulating_supply ??
    payload?.supply?.circulatingSupply ??
    payload?.supply?.circulating_supply ??
    null;

  return {
    success: payload?.success ?? true,
    circulatingSupply:
      typeof circulatingSupply === "number" ? circulatingSupply : null,
  };
}

export interface CreateProposalInput {
  title: string;
  options: string[];
  durationDays: number;
}

export async function createGovernanceProposal(
  keyId: string,
  input: CreateProposalInput,
  walletAddress: string,
  token?: string,
): Promise<GovernanceProposal> {
  const payload = await apiClient.post<any>(
    `/keys/${keyId}/proposals`,
    {
      title: input.title,
      options: input.options,
      durationDays: input.durationDays,
      wallet: walletAddress,
    },
    { token },
  );
  return normalizeProposal(payload);
}

export async function transferCreatorKey(
  keyId: string,
  recipient: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/keys/${keyId}/transfer`, { recipient, quantity, wallet: walletAddress }, { token: token });
}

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

function normalizeVestingSchedule(raw: any, keyId: string): VestingSchedule {
  const endDate = raw.endDate ?? raw.end_date ?? null;
  return {
    keyId: raw.keyId ?? raw.key_id ?? keyId,
    keyTitle: raw.keyTitle ?? raw.key_title,
    totalKeys: raw.totalKeys ?? raw.total_keys ?? 0,
    vestedAmount: raw.vestedAmount ?? raw.vested_amount ?? 0,
    claimedAmount: raw.claimedAmount ?? raw.claimed_amount ?? 0,
    claimableAmount: raw.claimableAmount ?? raw.claimable_amount ?? 0,
    startDate: raw.startDate ?? raw.start_date ?? null,
    endDate,
    vestingEndsAt: raw.vestingEndsAt ?? raw.vesting_ends_at ?? endDate,
  };
}

export async function fetchVestingSchedule(
  keyId: string,
  walletAddress: string,
  token?: string,
  signal?: AbortSignal,
): Promise<VestingSchedule | null> {
  try {
    const payload = await apiClient.get<any>(
      `/vesting/${keyId}/${encodeURIComponent(walletAddress)}`,
      { token, signal },
    );
    if (!payload) return null;
    return normalizeVestingSchedule(payload, keyId);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function claimVestedKeys(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/vesting/${keyId}/${encodeURIComponent(walletAddress)}/claim`, { wallet: walletAddress }, { token: token });
}

export async function updateKeySupplyCap(
  keyId: string,
  supplyCap: number,
  token?: string,
): Promise<KeySupply> {
  try {
    const payload = await apiClient.patch<any>(
      `/keys/${keyId}/supply`,
      { supplyCap },
      { token },
    );
    return normalizeKeySupply(payload);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      throw new ApiConflictError(
        error.message || "Supply cap conflicts with the current circulating supply",
      );
    }
    throw error;
  }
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

function normalizeMonthlyRevenue(raw: any): MonthlyRevenue {
  return {
    month: raw.month ?? raw.period ?? "",
    royaltyEarned: raw.royaltyEarned ?? raw.royalty_earned ?? 0,
  };
}

function normalizeCreatorRevenue(raw: any): CreatorRevenue {
  const monthly =
    raw.monthlyBreakdown ?? raw.monthly_breakdown ?? raw.monthly ?? [];

  return {
    totalRoyaltyEarned: raw.totalRoyaltyEarned ?? raw.total_royalty_earned ?? 0,
    buyRoyaltyEarned: raw.buyRoyaltyEarned ?? raw.buy_royalty_earned ?? 0,
    sellRoyaltyEarned: raw.sellRoyaltyEarned ?? raw.sell_royalty_earned ?? 0,
    tradeCount: raw.tradeCount ?? raw.trade_count ?? 0,
    monthlyBreakdown: monthly.map(normalizeMonthlyRevenue),
  };
}

export async function fetchCreatorRevenue(
  keyId: string,
  token?: string,
  signal?: AbortSignal,): Promise<CreatorRevenue> {
  return normalizeCreatorRevenue(await apiClient.get<any>(`/creator/${keyId}/revenue`, { token: token, signal }));
}

export interface DividendDistributionResult {
  totalDistributed: number;
  perKeyAmount: number;
  holderCount: number;
}

function normalizeDividendResult(
  raw: any,
  fallbackAmount: number,
): DividendDistributionResult {
  return {
    totalDistributed:
      raw.totalDistributed ?? raw.total_distributed ?? fallbackAmount,
    perKeyAmount: raw.perKeyAmount ?? raw.per_key_amount ?? 0,
    holderCount: raw.holderCount ?? raw.holder_count ?? 0,
  };
}

export async function distributeDividend(
  keyId: string,
  amount: number,
  walletAddress: string,
  token?: string,
): Promise<DividendDistributionResult> {
  const payload = await apiClient.post<any>(
    `/keys/${keyId}/distribute-dividend`,
    { amount, wallet: walletAddress },
    { token },
  );
  return normalizeDividendResult(payload, amount);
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

function normalizeWhitelistEntry(raw: any): WhitelistEntry {
  if (typeof raw === "string") return { address: raw };
  return {
    address: raw.address ?? raw.wallet ?? "",
    addedAt: raw.addedAt ?? raw.added_at ?? undefined,
  };
}

export async function fetchKeyWhitelist(
  keyId: string,
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<WhitelistResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const payload = await apiClient.get<any>(`/creator/${keyId}/whitelist?${params}`, { token: token, signal });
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
  const payload = await apiClient.post<any>(
    `/creator/${keyId}/whitelist/add`,
    { address },
    { token },
  );
  return normalizeWhitelistEntry(payload);
}

export async function removeWhitelistAddress(
  keyId: string,
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.post(`/creator/${keyId}/whitelist/remove`, { address }, { token: token });
}

export async function updateWhitelistMode(
  keyId: string,
  enabled: boolean,
  token?: string,
): Promise<{ whitelist_enabled: boolean }> {
  const payload = await apiClient.post<any>(
    `/creator/${keyId}/whitelist/mode`,
    { enabled },
    { token },
  );
  return {
    whitelist_enabled:
      payload.whitelist_enabled ?? payload.whitelistEnabled ?? enabled,
  };
}

export interface KeyReinvestmentSettings { enabled: boolean; defaultEnabled: boolean; }

export interface ReinvestmentPreview { expectedKeys: number; estimatedFee: number; distributionAmount: number; }

export async function fetchKeyReinvestmentSettings(keyId: string, token?: string, signal?: AbortSignal): Promise<KeyReinvestmentSettings> {
  return apiClient.get(`/investor/keys/${encodeURIComponent(keyId)}/reinvestment`, { token: token, signal });
}

export async function saveKeyReinvestmentSettings(keyId: string, input: KeyReinvestmentSettings, token?: string): Promise<KeyReinvestmentSettings> {
  return apiClient.put(`/investor/keys/${encodeURIComponent(keyId)}/reinvestment`, input, { token: token });
}

export async function previewDividendReinvestment(keyId: string, amount: number, token?: string): Promise<ReinvestmentPreview> {
  return apiClient.post(`/investor/keys/${encodeURIComponent(keyId)}/reinvestment/preview`, { amount }, { token: token });
}

export async function confirmDividendReinvestment(keyId: string, amount: number, token?: string): Promise<{ success: boolean; availableAmount: number }> {
  return apiClient.post(`/investor/keys/${encodeURIComponent(keyId)}/reinvestment/confirm`, { amount }, { token: token });
}

export async function claimAllDividends(): Promise<InvestorDividendsResponse> {
  const payload = await apiClient.post<any>("/investor/claim-dividends");
  // Backend may return the refreshed summary or just success.
  if (
    payload &&
    (payload.claimable ||
      payload.claimsByCycle ||
      payload.total_earned !== undefined)
  ) {
    return normalizeInvestorDividends(payload);
  }
  return fetchInvestorDividends();
}

export async function claimDividendCycle(
  cycleId: string,
): Promise<{ success: boolean; transaction_hash?: string }> {
  return apiClient.post<{ success: boolean; transaction_hash?: string }>(
    `/investor/dividends/${encodeURIComponent(cycleId)}/claim`,
  );
}

export async function fetchInvestorDividends(
  signal?: AbortSignal,
): Promise<InvestorDividendsResponse> {
  return normalizeInvestorDividends(await apiClient.get<any>(`/investor/dividends`, { signal }));
}

export async function fetchYieldVesting(
  walletAddress: string,
  signal?: AbortSignal,
): Promise<InvoiceYieldVesting[]> {
  const json = await apiClient.get<any>(`/investor/yield-vesting?address=${encodeURIComponent(walletAddress)}`, { signal });
  return Array.isArray(json) ? json : (json.schedules ?? []);
}

export interface InvoiceYieldVesting {
  invoice_id: string;
  invoice_title: string;
  total_yield: number;
  claimed_yield: number;
  tranches: YieldTranche[];
}

export interface InvestorDividendsResponse {
  total_earned: number;
  total_pending: number;
  claimable: DividendCycle[];
  history: DividendClaimRecord[];
}

export interface DividendCycle {
  cycle: string;
  cycle_id?: string;
  amount: number;
  distribution_date: string;
  claimable: boolean;
  claimed?: boolean;
  transaction_hash?: string | null;
}

export interface DividendClaimRecord {
  cycle: string;
  amount: number;
  claimed_at: string;
  transaction_hash: string;
}

function normalizeInvestorDividends(raw: any): InvestorDividendsResponse {
  const claimableRaw: any[] = Array.isArray(raw.claimable)
    ? raw.claimable
    : Array.isArray(raw.claimsByCycle)
      ? raw.claimsByCycle
      : Array.isArray(raw.cycles)
        ? raw.cycles
        : [];
  const historyRaw: any[] = Array.isArray(raw.history)
    ? raw.history
    : Array.isArray(raw.claimed)
      ? raw.claimed
      : [];
  const claimable = claimableRaw.map(normalizeDividendCycle);
  const history = historyRaw.map(normalizeDividendClaimRecord);
  const total_pending = Number(
    raw.total_pending ?? raw.totalPending ?? raw.pendingClaims ?? 0,
  );
  const total_earned = Number(
    raw.total_earned ?? raw.totalEarned ?? raw.totalEarnedXlm ?? 0,
  );
  // Aggregate fallback when backend only sends cycles.
  const pendingFallback = claimable
    .filter((c) => c.claimable && !c.claimed)
    .reduce((sum, c) => sum + c.amount, 0);
  const earnedFallback =
    pendingFallback + history.reduce((sum, h) => sum + h.amount, 0);
  return {
    total_earned: total_earned || earnedFallback,
    total_pending:
      raw.total_pending !== undefined ? total_pending : pendingFallback,
    claimable,
    history,
  };
}

function normalizeDividendCycle(raw: any): DividendCycle {
  const cycle = String(
    raw.cycle ?? raw.cycle_id ?? raw.cycleId ?? raw.id ?? "",
  );
  const amount = Number(raw.amount ?? raw.claimable_amount ?? 0);
  const distribution_date = String(
    raw.distribution_date ??
      raw.distributionDate ??
      raw.date ??
      raw.created_at ??
      "",
  );
  const claimed = Boolean(raw.claimed ?? false);
  return {
    cycle,
    cycle_id: raw.cycle_id ?? raw.cycleId ?? cycle,
    amount,
    distribution_date,
    claimable: typeof raw.claimable === "boolean" ? raw.claimable : !claimed,
    claimed,
    transaction_hash: raw.transaction_hash ?? raw.transactionHash ?? null,
  };
}

function normalizeDividendClaimRecord(raw: any): DividendClaimRecord {
  return {
    cycle: String(raw.cycle ?? raw.cycle_id ?? ""),
    amount: Number(raw.amount ?? 0),
    claimed_at: String(raw.claimed_at ?? raw.claimedAt ?? raw.date ?? ""),
    transaction_hash: String(
      raw.transaction_hash ?? raw.transactionHash ?? raw.tx_hash ?? "",
    ),
  };
}
