/**
 * Account sync helpers for locally cached collections (#830).
 *
 * Saved views and savings goals use browser storage only as an offline
 * cache. The account endpoints are the source of truth; when both sides
 * have a copy, the one with the later `updatedAt` wins, and local entries
 * the server has not seen yet are pushed on the next successful sync.
 */

export interface SyncableEntry {
  id: string;
  updatedAt?: string;
}

export function toTimestamp(iso: string | undefined | null): number {
  if (!iso) return 0;
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Merges the server list with the browser cache. Local-only entries are
 * kept so offline work is not lost, and per-id the newer `updatedAt` wins.
 */
export function mergeByUpdatedAt<T extends SyncableEntry>(
  remote: T[],
  local: T[],
): T[] {
  const byId = new Map<string, T>();
  for (const entry of remote) byId.set(entry.id, entry);
  for (const entry of local) {
    const existing = byId.get(entry.id);
    if (!existing || toTimestamp(entry.updatedAt) > toTimestamp(existing.updatedAt)) {
      byId.set(entry.id, entry);
    }
  }
  return [...byId.values()];
}

/** Local entries that still need to be sent to the account API. */
export function pendingPushes<T extends SyncableEntry>(
  remote: T[],
  local: T[],
): T[] {
  const remoteById = new Map(remote.map((entry) => [entry.id, entry]));
  return local.filter((entry) => {
    const existing = remoteById.get(entry.id);
    return !existing || toTimestamp(entry.updatedAt) > toTimestamp(existing.updatedAt);
  });
}

/** Ids present on the server but no longer in the local cache. */
export function pendingDeletes<T extends SyncableEntry>(
  remote: T[],
  local: T[],
): T[] {
  const localIds = new Set(local.map((entry) => entry.id));
  return remote.filter((entry) => !localIds.has(entry.id));
}
