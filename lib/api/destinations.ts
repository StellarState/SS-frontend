/**
 * Server-backed payout destinations (#827).
 *
 *   GET    /me/destinations             -> { items: [...] }
 *   POST   /me/destinations             { label, address, requires_memo, memo }
 *   PATCH  /me/destinations/:id         { label?, address?, requires_memo?, memo? }
 *   DELETE /me/destinations/:id
 *   POST   /me/destinations/:id/confirm { code }
 *   POST   /me/destinations/import      { items: [{ label, address, requires_memo, memo }] }
 *
 * Every mutation carries a wallet signature or second-factor code in the
 * `X-Confirmation-Code` header so a stolen session alone cannot redirect payouts.
 */

import {
  isValidStellarAddress,
  type Destination,
  type DestinationInput,
} from "@/lib/destinations";
import { API_BASE, ApiError, readApiJson } from "./shared";

const url = (id?: string) =>
  id
    ? `${API_BASE}/me/destinations/${encodeURIComponent(id)}`
    : `${API_BASE}/me/destinations`;

function toDestination(raw: unknown): Destination {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    id: typeof value.id === "string" ? value.id : String(value.id ?? ""),
    label: typeof value.label === "string" ? value.label : "",
    address: typeof value.address === "string" ? value.address : "",
    memo: typeof value.memo === "string" && value.memo ? value.memo : undefined,
    requiresMemo: Boolean(value.requiresMemo ?? value.requires_memo),
    confirmed: Boolean(value.confirmed),
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : typeof value.created_at === "string"
          ? value.created_at
          : new Date(0).toISOString(),
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : typeof value.updated_at === "string"
          ? value.updated_at
          : new Date(0).toISOString(),
  };
}

function toWire(input: Partial<DestinationInput>): Record<string, unknown> {
  return {
    ...(input.label !== undefined ? { label: input.label } : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.requiresMemo !== undefined ? { requires_memo: input.requiresMemo } : {}),
    ...(input.memo !== undefined ? { memo: input.memo } : {}),
  };
}

function headers(confirmation?: string): Record<string, string> {
  return confirmation ? { "X-Confirmation-Code": confirmation } : {};
}

/** Rejects malformed Stellar addresses client-side before they reach the API. */
function assertValid(input: Partial<DestinationInput>): void {
  if (input.address !== undefined && !isValidStellarAddress(input.address)) {
    throw new ApiError(400, "Invalid Stellar address.");
  }
}

export async function fetchDestinations(): Promise<Destination[]> {
  const res = await fetch(url(), { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, "Failed to load destinations");
  const payload = await readApiJson<{ items?: unknown[] }>(res);
  return Array.isArray(payload.items) ? payload.items.map(toDestination) : [];
}

export async function createDestination(
  input: DestinationInput,
  confirmation?: string,
): Promise<Destination> {
  assertValid(input);
  const res = await fetch(url(), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers(confirmation) },
    credentials: "include",
    body: JSON.stringify(toWire(input)),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to save destination");
  return toDestination(await readApiJson<unknown>(res));
}

export async function patchDestination(
  id: string,
  patch: Partial<DestinationInput>,
  confirmation?: string,
): Promise<Destination> {
  assertValid(patch);
  const res = await fetch(url(id), {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers(confirmation) },
    credentials: "include",
    body: JSON.stringify(toWire(patch)),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to update destination");
  return toDestination(await readApiJson<unknown>(res));
}

export async function deleteDestination(
  id: string,
  confirmation?: string,
): Promise<void> {
  const res = await fetch(url(id), {
    method: "DELETE",
    credentials: "include",
    headers: headers(confirmation),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to delete destination");
}

/** Second-factor (or wallet) confirmation before a destination can receive payouts. */
export async function confirmDestination(
  id: string,
  code: string,
): Promise<Destination> {
  const res = await fetch(`${url(id)}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to confirm destination");
  return toDestination(await readApiJson<unknown>(res));
}

/**
 * Imports browser-stored destinations after the user has reviewed them.
 * Items are validated first; anything malformed is dropped rather than uploaded.
 */
export async function importDestinations(
  items: DestinationInput[],
): Promise<Destination[]> {
  const safe = items.filter((item) => isValidStellarAddress(item.address));
  if (safe.length === 0) return [];
  const res = await fetch(`${url()}/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ items: safe.map(toWire) }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to import destinations");
  const payload = await readApiJson<{ items?: unknown[]; imported?: unknown[] }>(res);
  const rows = payload.items ?? payload.imported ?? [];
  return Array.isArray(rows) ? rows.map(toDestination) : [];
}
