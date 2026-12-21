/**
 * Account-backed saved marketplace views (#830).
 *
 *   GET    /me/views        -> { items: [{ id, name, params, created_at, updated_at }] }
 *   POST   /me/views        { id, name, params, updated_at }
 *   PATCH  /me/views/:id    { name, params, updated_at }
 *   DELETE /me/views/:id
 *
 * The account endpoints are the source of truth; browser storage is only an
 * offline cache. `updated_at` drives conflict resolution so the most recent
 * edit wins regardless of which device made it.
 */

import { apiClient } from "./shared";

export interface SavedView {
  id: string;
  name: string;
  /** Encoded filter state as a URLSearchParams string */
  params: string;
  createdAt: string;
  updatedAt: string;
}

const PATH = "/me/views";

function toView(raw: unknown): SavedView {
  const value = (raw ?? {}) as Record<string, unknown>;
  const createdAt =
    typeof value.createdAt === "string"
      ? value.createdAt
      : typeof value.created_at === "string"
        ? value.created_at
        : new Date(0).toISOString();
  return {
    id: String(value.id ?? ""),
    name: typeof value.name === "string" ? value.name : "",
    params: typeof value.params === "string" ? value.params : "",
    createdAt,
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : typeof value.updated_at === "string"
          ? value.updated_at
          : createdAt,
  };
}

function toWire(view: SavedView): Record<string, unknown> {
  return {
    id: view.id,
    name: view.name,
    params: view.params,
    created_at: view.createdAt,
    updated_at: view.updatedAt,
  };
}

export async function fetchSavedViews(signal?: AbortSignal): Promise<SavedView[]> {
  const payload = await apiClient.get<{ items?: unknown[] }>(PATH, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  return Array.isArray(payload.items) ? payload.items.map(toView) : [];
}

export async function pushSavedView(view: SavedView): Promise<SavedView> {
  const payload = await apiClient.post<unknown>(PATH, toWire(view), {
    credentials: "include",
  });
  return toView(payload);
}

export async function patchSavedView(view: SavedView): Promise<SavedView> {
  const payload = await apiClient.patch<unknown>(
    `${PATH}/${encodeURIComponent(view.id)}`,
    toWire(view),
    { credentials: "include" },
  );
  return toView(payload);
}

export async function deleteSavedView(id: string): Promise<void> {
  await apiClient.delete<void>(`${PATH}/${encodeURIComponent(id)}`, {
    credentials: "include",
    parseAs: "void",
  });
}
