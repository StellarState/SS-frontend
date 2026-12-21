/** Server-backed governance delegations with wallet-signed submissions (#822). */

import { API_BASE, authHeaders, readApiJson } from "./shared";
import type {
  DelegationScope,
  GovernanceDelegation,
} from "@/lib/governanceDelegation";

export interface SubmitDelegationInput {
  keyId: string;
  delegatorAddress: string;
  delegateAddress: string;
  scope: DelegationScope;
  votingWeight: number;
  expiresAt: string;
}

function normalizeDelegation(raw: unknown): GovernanceDelegation | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id : "";
  if (!id) return null;

  const scope = (typeof record.scope === "string" ? record.scope : "all") as DelegationScope;
  const status = (
    typeof record.status === "string" ? record.status : "active"
  ) as GovernanceDelegation["status"];

  return {
    id,
    keyId:
      typeof record.keyId === "string"
        ? record.keyId
        : typeof record.key_id === "string"
          ? record.key_id
          : "",
    delegatorAddress:
      typeof record.delegatorAddress === "string"
        ? record.delegatorAddress
        : typeof record.delegator_address === "string"
          ? record.delegator_address
          : "",
    delegateAddress:
      typeof record.delegateAddress === "string"
        ? record.delegateAddress
        : typeof record.delegate_address === "string"
          ? record.delegate_address
          : "",
    scope,
    votingWeight: Number(record.votingWeight ?? record.voting_weight ?? 0),
    createdAt:
      typeof record.createdAt === "string"
        ? record.createdAt
        : typeof record.created_at === "string"
          ? record.created_at
          : new Date().toISOString(),
    expiresAt:
      typeof record.expiresAt === "string"
        ? record.expiresAt
        : typeof record.expires_at === "string"
          ? record.expires_at
          : new Date().toISOString(),
    status,
    revokedAt:
      typeof record.revokedAt === "string"
        ? record.revokedAt
        : typeof record.revoked_at === "string"
          ? record.revoked_at
          : undefined,
  };
}

export async function fetchGovernanceDelegations(
  keyId: string,
  jwt?: string
): Promise<GovernanceDelegation[]> {
  const res = await fetch(
    `${API_BASE}/governance/delegations?keyId=${encodeURIComponent(keyId)}`,
    { headers: authHeaders(jwt) }
  );
  if (!res.ok) throw new Error("Failed to load governance delegations");
  const payload = await readApiJson<unknown>(res);
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { delegations?: unknown[] })?.delegations)
      ? (payload as { delegations: unknown[] }).delegations
      : [];
  return rows
    .map(normalizeDelegation)
    .filter((row): row is GovernanceDelegation => row !== null);
}

export async function requestDelegationChallenge(
  address: string
): Promise<{ challengeXdr: string }> {
  const res = await fetch(`${API_BASE}/governance/delegations/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to request delegation challenge");
  return readApiJson(res);
}

export async function submitGovernanceDelegation(
  input: SubmitDelegationInput,
  signedXdr: string,
  jwt?: string
): Promise<GovernanceDelegation> {
  const res = await fetch(`${API_BASE}/governance/delegations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(jwt),
    },
    body: JSON.stringify({ ...input, signedXdr }),
  });
  if (!res.ok) throw new Error("Failed to submit delegation");
  const payload = await readApiJson<unknown>(res);
  const record = normalizeDelegation(payload);
  if (!record) throw new Error("Server did not return a delegation id");
  return record;
}

export async function revokeGovernanceDelegation(
  delegationId: string,
  signedXdr: string,
  jwt?: string
): Promise<GovernanceDelegation> {
  const res = await fetch(
    `${API_BASE}/governance/delegations/${encodeURIComponent(delegationId)}/revoke`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(jwt),
      },
      body: JSON.stringify({ signedXdr }),
    }
  );
  if (!res.ok) throw new Error("Failed to revoke delegation");
  const payload = await readApiJson<unknown>(res);
  const record = normalizeDelegation(payload);
  if (!record) throw new Error("Server did not return the revoked delegation");
  return record;
}
