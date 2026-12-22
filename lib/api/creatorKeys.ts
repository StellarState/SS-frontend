import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, booleanField, enumField, nullableNumberField, nullableStringField, numberField, optionalBooleanField, optionalNumberField, optionalStringField, recordField, stringField } from "@/lib/unknown";
import { conflictError, readErrorMessage } from "./errors";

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

function normalizeCreatorKeyDetail(input: unknown): CreatorKeyDetail {
  const raw = asRecord(input);
  const bond = recordField(raw, ["performance_bond"]);
  return {
    id: stringField(raw, ["id"]),
    title: stringField(raw, ["title", "name"]),
    creator_name: stringField(raw, ["creator_name", "creatorName", "creator"]),
    description: optionalStringField(raw, ["description"]),
    price: numberField(raw, ["price"]),
    holders_count: numberField(raw, ["holders_count", "holdersCount"]),
    whitelist_enabled: booleanField(raw, [
      "whitelist_enabled",
      "whitelistEnabled",
    ]),
    holder_balance: optionalNumberField(raw, [
      "holder_balance",
      "holderBalance",
    ]),
    is_holder: optionalBooleanField(raw, ["is_holder", "isHolder"]),
    is_creator: optionalBooleanField(raw, ["is_creator", "isCreator"]),
    performance_bond: bond
      ? {
          amount: numberField(bond, ["amount"]),
          state: enumField(
            bond,
            ["state"],
            ["staked", "released", "forfeited"] as const,
            "staked",
          ),
          maturity_milestone: nullableStringField(bond, [
            "maturity_milestone",
          ]),
          release_timestamp: nullableStringField(bond, ["release_timestamp"]),
          forfeiture_reason: nullableStringField(bond, ["forfeiture_reason"]),
        }
      : null,
  };
}

function normalizeProposal(input: unknown): GovernanceProposal {
  const raw = asRecord(input);
  return {
    id: stringField(raw, ["id"]),
    title: stringField(raw, ["title"]),
    status: enumField(raw, ["status"], ["active", "closed"] as const, "active"),
    expires_at: stringField(raw, ["expires_at", "expiresAt"]),
    snapshot_ledger: optionalNumberField(raw, [
      "snapshot_ledger",
      "snapshotLedger",
    ]),
    user_voting_weight: optionalNumberField(raw, [
      "user_voting_weight",
      "userVotingWeight",
    ]),
    user_has_voted: optionalBooleanField(raw, [
      "user_has_voted",
      "userHasVoted",
    ]),
    winning_option_index: optionalNumberField(raw, [
      "winning_option_index",
      "winningOptionIndex",
    ]),
    winning_option: optionalStringField(raw, [
      "winning_option",
      "winningOption",
    ]),
    options: arrayField(raw, ["options"]).map((optionInput) => {
      const option = asRecord(optionInput);
      return {
        label: stringField(option, ["label", "title", "name"]),
        vote_weight: numberField(option, [
          "vote_weight",
          "voteWeight",
          "votes",
        ]),
      };
    }),
  };
}

function normalizeKeySupply(input: unknown): KeySupply {
  const raw = asRecord(input);
  const circulatingSupply = numberField(raw, [
    "circulatingSupply",
    "circulating_supply",
    "circulating",
  ]);
  const supplyCap = nullableNumberField(raw, ["supplyCap", "supply_cap"]);
  const remainingMintable =
    nullableNumberField(raw, ["remainingMintable", "remaining_mintable"]) ??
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
): Promise<CreatorKeyDetail> {
  const res = await fetch(`${API_BASE}/keys/${keyId}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch key detail");
  return normalizeCreatorKeyDetail(await res.json());
}

export async function fetchKeyProposals(
  keyId: string,
  status: "active" | "closed",
  token?: string,
): Promise<GovernanceProposalsResponse> {
  const params = new URLSearchParams({ status });
  const res = await fetch(`${API_BASE}/keys/${keyId}/proposals?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch governance proposals");
  const payload = await res.json();
  const proposals = Array.isArray(payload)
    ? payload
    : (payload.proposals ?? []);
  return { proposals: proposals.map(normalizeProposal) };
}

export async function fetchKeySupply(
  keyId: string,
  token?: string,
): Promise<KeySupply> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/supply`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch key supply");
  return normalizeKeySupply(await res.json());
}

export async function buyCreatorKey(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/buy`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Failed to buy key");
  return res.json();
}

export async function castGovernanceVote(
  keyId: string,
  proposalId: string,
  optionIndex: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/keys/${keyId}/proposals/${proposalId}/votes`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({ optionIndex, wallet: walletAddress }),
    },
  );
  if (!res.ok) throw new Error("Failed to cast vote");
  return res.json();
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
  const res = await fetch(`${API_BASE}/keys/${keyId}/burn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ quantity, wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Failed to burn key");

  const payload = await res.json();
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
  const res = await fetch(`${API_BASE}/keys/${keyId}/proposals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({
      title: input.title,
      options: input.options,
      durationDays: input.durationDays,
      wallet: walletAddress,
    }),
  });
  if (!res.ok) throw new Error("Failed to create proposal");
  return normalizeProposal(await res.json());
}

export async function transferCreatorKey(
  keyId: string,
  recipient: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/transfer`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ recipient, quantity, wallet: walletAddress }),
  });
  if (!res.ok) throw new Error("Failed to transfer key");
  return res.json();
}

export async function claimVestedKeys(
  keyId: string,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/vesting/${keyId}/${encodeURIComponent(walletAddress)}/claim`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({ wallet: walletAddress }),
    },
  );
  if (!res.ok) throw new Error("Failed to claim vested keys");
  return res.json();
}

export async function updateKeySupplyCap(
  keyId: string,
  supplyCap: number,
  token?: string,
): Promise<KeySupply> {
  const res = await fetch(`${API_BASE}/keys/${keyId}/supply`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(token),
    },
    body: JSON.stringify({ supplyCap }),
  });

  if (res.status === 409) {
    throw conflictError(
      await readErrorMessage(
        res,
        "Supply cap conflicts with the current circulating supply",
      ),
    );
  }
  if (!res.ok) throw new Error("Failed to update supply cap");

  return normalizeKeySupply(await res.json());
}
