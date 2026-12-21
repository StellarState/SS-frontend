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

import { API_BASE, ApiError, readApiJson } from "./shared";

export interface SavedView {
  id: string;
  name: string;
  /** Encoded filter state as a URLSearchParams string */
  params: string;
  createdAt: string;
  updatedAt: string;
}

const URL = `${API_BASE}/me/views`;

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

export async function fetchSavedViews(): Promise<SavedView[]> {
  const res = await fetch(URL, { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, "Failed to load saved views");
  const payload = await readApiJson<{ items?: unknown[] }>(res);
  return Array.isArray(payload.items) ? payload.items.map(toView) : [];
}

export async function pushSavedView(view: SavedView): Promise<SavedView> {
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(toWire(view)),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to save view");
  return toView(await readApiJson<unknown>(res));
}

export async function patchSavedView(view: SavedView): Promise<SavedView> {
  const res = await fetch(`${URL}/${encodeURIComponent(view.id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(toWire(view)),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to update view");
  return toView(await readApiJson<unknown>(res));
}

export async function deleteSavedView(id: string): Promise<void> {
  const res = await fetch(`${URL}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to delete view");
}
