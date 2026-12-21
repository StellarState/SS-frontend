"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  deleteSavedView,
  fetchSavedViews,
  patchSavedView,
  pushSavedView,
  type SavedView,
} from "@/lib/api/savedViews";
import {
  mergeByUpdatedAt,
  pendingPushes,
  toTimestamp,
} from "@/lib/accountSync";
import { getRawStorageItem, setRawStorageItem } from "@/lib/storage";
import { queryKeys } from "@/lib/queryKeys";

export const MAX_VIEWS = 20;
const LS_KEY = "tipz_saved_views";
const DELETED_KEY = "tipz_saved_views_deleted";
const VIEWS_QUERY_KEY = queryKeys.account.savedViews;

export type { SavedView };

// ---------------------------------------------------------------------------
// Local cache (offline mirror, never the source of truth)
// ---------------------------------------------------------------------------

function readLocalViews(): SavedView[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = getRawStorageItem(LS_KEY);
    return raw ? (JSON.parse(raw) as SavedView[]) : [];
  } catch {
    return [];
  }
}

function writeLocalViews(views: SavedView[]): void {
  try {
    setRawStorageItem(LS_KEY, JSON.stringify(views));
  } catch {
    // Cache unavailable; the account copy still stands.
  }
}

function readDeletedIds(): string[] {
  try {
    const raw = getRawStorageItem(DELETED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeDeletedIds(ids: string[]): void {
  try {
    setRawStorageItem(DELETED_KEY, JSON.stringify(ids));
  } catch {
    // Best effort.
  }
}

function touch(view: Omit<SavedView, "createdAt" | "updatedAt"> & Partial<SavedView>): SavedView {
  const now = new Date().toISOString();
  return {
    id: view.id,
    name: view.name,
    params: view.params,
    createdAt: view.createdAt ?? now,
    updatedAt: now,
  };
}

// ---------------------------------------------------------------------------
// Sync: account endpoints win, browser storage is only an offline cache
// ---------------------------------------------------------------------------

export interface SavedViewsState {
  views: SavedView[];
  syncError: string | null;
}

async function syncViews(): Promise<SavedViewsState> {
  const local = readLocalViews();
  try {
    const remote = await fetchSavedViews();
    const remoteIds = new Set(remote.map((view) => view.id));

    for (const entry of pendingPushes(remote, local)) {
      try {
        await (remoteIds.has(entry.id) ? patchSavedView(entry) : pushSavedView(entry));
      } catch {
        // Left in the cache; the next sync retries it.
      }
    }

    const deletedIds = readDeletedIds();
    const stillDeleted: string[] = [];
    for (const id of deletedIds) {
      try {
        await deleteSavedView(id);
      } catch {
        stillDeleted.push(id);
      }
    }
    writeDeletedIds(stillDeleted);

    const merged = mergeByUpdatedAt(remote, readLocalViews()).filter(
      (view) => !deletedIds.includes(view.id),
    );
    writeLocalViews(merged);
    return { views: merged, syncError: null };
  } catch {
    return {
      views: local,
      syncError: "Could not sync saved views. Your changes are cached and will sync later.",
    };
  }
}

export function encodeFilters(filters: Record<string, string>): string {
  return new URLSearchParams(filters).toString();
}

export function decodeFilters(params: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(params).entries());
}

// ---------------------------------------------------------------------------
// Query: list saved views
// ---------------------------------------------------------------------------

export function useSavedViews() {
  const query = useQuery<SavedViewsState>({
    queryKey: VIEWS_QUERY_KEY,
    queryFn: syncViews,
    staleTime: 60_000,
  });
  return {
    views: query.data?.views ?? [],
    syncError: query.data?.syncError ?? null,
    isLoading: query.isLoading,
    updatedAt: query.data?.views.map((v) => v.updatedAt).join(",") ?? "",
  };
}

// ---------------------------------------------------------------------------
// Mutations: write through to the account, keep the cache in step
// ---------------------------------------------------------------------------

function useViewsMutation<TVars, TResult>(
  run: (vars: TVars, current: SavedView[]) => Promise<TResult>,
  apply: (result: TResult, current: SavedView[]) => SavedView[],
) {
  const queryClient = useQueryClient();

  return async (vars: TVars): Promise<TResult> => {
    const state = queryClient.getQueryData<SavedViewsState>(VIEWS_QUERY_KEY);
    const current = state?.views ?? readLocalViews();
    try {
      const result = await run(vars, current);
      const next = apply(result, current);
      writeLocalViews(next);
      queryClient.setQueryData<SavedViewsState>(VIEWS_QUERY_KEY, {
        views: next,
        syncError: null,
      });
      return result;
    } catch (error) {
      // Keep the optimistic cache entry so offline changes sync later.
      writeLocalViews(current);
      queryClient.setQueryData<SavedViewsState>(VIEWS_QUERY_KEY, {
        views: current,
        syncError:
          error instanceof Error ? error.message : "Could not sync saved views.",
      });
      throw error;
    }
  };
}

export function useSaveView() {
  return useViewsMutation<{ name: string; params: string }, SavedView>(
    async ({ name, params }, current) => {
      if (current.length >= MAX_VIEWS) {
        throw new Error(`You have reached the maximum of ${MAX_VIEWS} saved views.`);
      }
      const created = touch({ id: crypto.randomUUID(), name, params });
      try {
        return await pushSavedView(created);
      } catch {
        // Offline: the cached copy is picked up by the next sync.
        return created;
      }
    },
    (created, current) => {
      toast.success(`View "${created.name}" saved.`);
      return [...current, created];
    },
  );
}

export function useRenameView() {
  return useViewsMutation<{ id: string; name: string }, SavedView>(
    async ({ id, name }, current) => {
      const existing = current.find((view) => view.id === id);
      const updated = touch({
        id,
        name,
        params: existing?.params ?? "",
        createdAt: existing?.createdAt,
      });
      try {
        return await patchSavedView(updated);
      } catch {
        return updated;
      }
    },
    (updated, current) => {
      toast.success(`View renamed to "${updated.name}".`);
      return current.map((v) => (v.id === updated.id ? updated : v));
    },
  );
}

export function useDeleteView() {
  return useViewsMutation<string, string>(
    async (id) => {
      try {
        await deleteSavedView(id);
      } catch {
        writeDeletedIds([...readDeletedIds().filter((x) => x !== id), id]);
      }
      return id;
    },
    (id, current) => {
      toast.success("View deleted.");
      return current.filter((view) => view.id !== id);
    },
  );
}

/** Marks a view as changed locally so conflict resolution keeps the newest edit. */
export function stampView(view: SavedView): SavedView {
  return { ...view, updatedAt: new Date().toISOString() };
}

export function isViewNewer(a: SavedView, b: SavedView): boolean {
  return toTimestamp(a.updatedAt) > toTimestamp(b.updatedAt);
}
