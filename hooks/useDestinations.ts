"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DESTINATIONS_STORAGE_KEY,
  parseDestinations,
  type Destination,
  type DestinationInput,
} from "@/lib/destinations";
import {
  confirmDestination as confirmDestinationApi,
  createDestination,
  deleteDestination,
  fetchDestinations,
  importDestinations,
  patchDestination,
} from "@/lib/api/destinations";
import { getRawStorageItem, removeRawStorageItem } from "@/lib/storage";

/**
 * Account-backed saved payout destinations (#827).
 *
 * The server is the source of truth; browser storage is only read once to
 * offer a migration of legacy entries, which the user must confirm before
 * anything is uploaded. Mutations require a wallet signature or second-factor
 * code, and each record exposes `updatedAt` so the panel can show when it
 * last changed.
 */
export function useDestinations() {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [pendingMigration, setPendingMigration] = useState<Destination[] | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const current = useRef<Destination[]>([]);
  const migrationChecked = useRef(false);

  const commit = useCallback((next: Destination[]) => {
    current.current = next;
    setDestinations(next);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      let stored: Destination[] = [];
      try {
        stored = parseDestinations(
          getRawStorageItem(DESTINATIONS_STORAGE_KEY),
        );
      } catch {
        stored = [];
      }

      try {
        const remote = await fetchDestinations();
        if (cancelled) return;
        commit(remote);
        setSyncError(null);
        if (!migrationChecked.current && stored.length > 0 && remote.length === 0) {
          setPendingMigration(stored);
        }
        if (stored.length === 0) clearLegacyStorage();
      } catch {
        if (cancelled) return;
        // Server unreachable: fall back to the legacy local list so the
        // withdrawal picker still works, and surface the sync error.
        commit(stored);
        setSyncError("Could not reach the server. Showing the last saved destinations.");
      } finally {
        if (!cancelled) {
          migrationChecked.current = true;
          setIsReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [commit]);

  const addDestinationRecord = useCallback(
    async (input: DestinationInput, confirmation?: string) => {
      const created = await createDestination(input, confirmation);
      commit([...current.current, created]);
      return created;
    },
    [commit],
  );

  const editDestination = useCallback(
    async (id: string, patch: Partial<DestinationInput>, confirmation?: string) => {
      const updated = await patchDestination(id, patch, confirmation);
      commit(current.current.map((d) => (d.id === id ? updated : d)));
      return updated;
    },
    [commit],
  );

  const removeDestinationRecord = useCallback(
    async (id: string, confirmation?: string) => {
      await deleteDestination(id, confirmation);
      commit(current.current.filter((d) => d.id !== id));
    },
    [commit],
  );

  const confirmDestination = useCallback(
    async (id: string, code: string) => {
      const confirmed = await confirmDestinationApi(id, code);
      commit(current.current.map((d) => (d.id === id ? confirmed : d)));
      return confirmed;
    },
    [commit],
  );

  /** Uploads the reviewed legacy entries, then drops the browser copy. */
  const migrateLocalEntries = useCallback(async () => {
    const pending = pendingMigration ?? [];
    if (pending.length === 0) return [];
    const imported = await importDestinations(
      pending.map(({ label, address, requiresMemo, memo }) => ({
        label,
        address,
        requiresMemo,
        memo,
      })),
    );
    commit([...current.current, ...imported]);
    setPendingMigration(null);
    clearLegacyStorage();
    return imported;
  }, [commit, pendingMigration]);

  /** Keeps the server list as-is and discards the legacy browser entries. */
  const dismissMigration = useCallback(() => {
    setPendingMigration(null);
    clearLegacyStorage();
  }, []);

  return {
    destinations,
    isReady,
    pendingMigration,
    syncError,
    addDestination: addDestinationRecord,
    editDestination,
    removeDestination: removeDestinationRecord,
    confirmDestination,
    migrateLocalEntries,
    dismissMigration,
  };
}

function clearLegacyStorage(): void {
  try {
    removeRawStorageItem(DESTINATIONS_STORAGE_KEY);
  } catch {
    // Storage unavailable; nothing to migrate either way.
  }
}
