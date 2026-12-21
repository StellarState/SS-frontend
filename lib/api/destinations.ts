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
import { apiClient, ApiError } from "./shared";

const path = (id?: string) =>
  id ? `/me/destinations/${encodeURIComponent(id)}` : "/me/destinations";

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

function confirmationHeaders(confirmation?: string): Record<string, string> {
  return confirmation ? { "X-Confirmation-Code": confirmation } : {};
}

/** Rejects malformed Stellar addresses client-side before they reach the API. */
function assertValid(input: Partial<DestinationInput>): void {
  if (input.address !== undefined && !isValidStellarAddress(input.address)) {
    throw new ApiError(400, "Invalid Stellar address.");
  }
}

export async function fetchDestinations(
  signal?: AbortSignal,
): Promise<Destination[]> {
  const payload = await apiClient.get<{ items?: unknown[] }>(path(), {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  return Array.isArray(payload.items) ? payload.items.map(toDestination) : [];
}

export async function createDestination(
  input: DestinationInput,
  confirmation?: string,
): Promise<Destination> {
  assertValid(input);
  const payload = await apiClient.post<unknown>(path(), toWire(input), {
    headers: confirmationHeaders(confirmation),
    credentials: "include",
  });
  return toDestination(payload);
}

export async function patchDestination(
  id: string,
  patch: Partial<DestinationInput>,
  confirmation?: string,
): Promise<Destination> {
  assertValid(patch);
  const payload = await apiClient.patch<unknown>(path(id), toWire(patch), {
    headers: confirmationHeaders(confirmation),
    credentials: "include",
  });
  return toDestination(payload);
}

export async function deleteDestination(
  id: string,
  confirmation?: string,
): Promise<void> {
  await apiClient.delete<void>(path(id), {
    credentials: "include",
    headers: confirmationHeaders(confirmation),
    parseAs: "void",
  });
}

/** Second-factor (or wallet) confirmation before a destination can receive payouts. */
export async function confirmDestination(
  id: string,
  code: string,
): Promise<Destination> {
  const payload = await apiClient.post<unknown>(
    `${path(id)}/confirm`,
    { code },
    { credentials: "include" },
  );
  return toDestination(payload);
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
  const payload = await apiClient.post<{ items?: unknown[]; imported?: unknown[] }>(
    `${path()}/import`,
    { items: safe.map(toWire) },
    { credentials: "include" },
  );
  const rows = payload.items ?? payload.imported ?? [];
  return Array.isArray(rows) ? rows.map(toDestination) : [];
}
