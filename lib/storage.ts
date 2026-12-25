/**
 * Safe, typed wrapper around `window.localStorage`.
 *
 * Direct `localStorage` access can throw (private browsing, disabled storage)
 * and stored values can be malformed. This module provides:
 *
 * - Typed `get` / `set` / `remove` helpers validated with Zod
 * - Namespaced, versioned keys listed in `STORAGE_KEYS`
 * - An in-memory fallback when storage is unavailable
 */

import { z } from "zod";

/** Namespaced, versioned keys. Add new keys here — never at call sites. */
export const STORAGE_KEYS = {
  preferences: "ss:1:preferences",
  wallet: "ss:1:wallet",
  sandboxMode: "ss:1:sandbox-mode",
  sandboxEnvironment: "ss:1:sandbox-environment",
  currency: "ss:1:currency",
  recentlyViewed: "ss:1:recently-viewed",
  agreement: "ss:1:agreement",
  changelogUnread: "ss:1:changelog-unread",
  taxProfile: "ss:1:tax-profile",
  destinations: "ss:1:destinations",
  savingsGoals: "ss:1:savings-goals",
  onboardingTour: "ss:1:onboarding-tour",
  savedViews: "ss:1:saved-views",
  crossTabSync: "ss:1:cross-tab-sync",
  suitability: "ss:1:suitability",
  discussion: "ss:1:discussion",
  governanceDelegation: "ss:1:governance-delegation",
  bulkPayment: "ss:1:bulk-payment",
  invoiceDocumentExpiry: "ss:1:invoice-document-expiry",
  alertPreferences: "ss:1:alert-preferences",
  auth: "ss:1:auth",
  stellarNetwork: "ss:1:stellar-network",
  localePreferences: "ss:1:locale-preferences",
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

const memoryFallback = new Map<string, string>();
/** Keys whose last write only reached memory (quota / denied storage). */
const memoryOnlyKeys = new Set<string>();

function getLocalStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  if (memoryOnlyKeys.has(key)) return memoryFallback.get(key) ?? null;
  try {
    const storage = getLocalStorage();
    if (!storage) return memoryFallback.get(key) ?? null;
    return storage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function writeRaw(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    const storage = getLocalStorage();
    if (!storage) {
      memoryOnlyKeys.add(key);
      return;
    }
    storage.setItem(key, value);
    memoryOnlyKeys.delete(key);
  } catch {
    // Private browsing or quota errors: memory copy still holds the value.
    memoryOnlyKeys.add(key);
  }
}

function removeRaw(key: string): void {
  memoryFallback.delete(key);
  memoryOnlyKeys.delete(key);
  try {
    getLocalStorage()?.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Reads and validates a stored value. Returns `fallback` when the key is
 * missing, JSON is malformed, or the Zod schema rejects the parsed value.
 */
export function getStorageItem<T>(
  key: StorageKey,
  schema: z.ZodType<T>,
  fallback: T,
): T {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : fallback;
  } catch {
    return fallback;
  }
}

/** Serializes and stores a value. Never throws. */
export function setStorageItem<T>(key: StorageKey, value: T): void {
  try {
    writeRaw(key, JSON.stringify(value));
  } catch {
    // Unserializable values are dropped silently.
  }
}

/** Removes a key from storage and the memory fallback. Never throws. */
export function removeStorageItem(key: StorageKey): void {
  removeRaw(key);
}

/** Minimal Storage-like surface backed by the safe helpers below. */
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Raw-string helpers for call sites that own their key/value format
 * (legacy keys, plain strings, JSON they parse themselves). Keys and
 * values are preserved exactly, so data stored before this migration
 * still loads. Reads never throw; writes fall back to memory on
 * quota/private-browsing errors instead of crashing the screen.
 */
export function getRawStorageItem(key: string): string | null {
  return readRaw(key);
}

export function setRawStorageItem(key: string, value: string): void {
  writeRaw(key, value);
}

export function removeRawStorageItem(key: string): void {
  removeRaw(key);
}

/**
 * Removes every stored key starting with one of `prefixes` (e.g. per-account
 * draft keys cleared on logout, #835). Enumerates real storage plus the
 * in-memory fallback. Never throws.
 */
export function removeStorageItemsByPrefix(
  prefixes: readonly string[],
): void {
  const doomed = new Set<string>();
  for (const key of memoryFallback.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) doomed.add(key);
  }
  try {
    if (typeof window !== "undefined") {
      const storage = window.localStorage;
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
          doomed.add(key);
        }
      }
    }
  } catch {
    // Storage may be unavailable (private mode); memory copy still cleared.
  }
  for (const key of doomed) removeRaw(key);
}

/**
 * Parses a JSON value stored under any key. Returns `fallback` when the
 * key is missing or the stored value is corrupt, so a bad value cannot
 * crash a screen.
 */
export function getJsonStorageItem<T>(key: string, fallback: T): T {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Storage-like adapter over the safe helpers, for APIs that accept a
 * Storage object (promotions, invoice templates). Writes still land in
 * real localStorage under the same keys.
 */
export function getBrowserStorage(): StorageLike {
  return {
    getItem: getRawStorageItem,
    setItem: setRawStorageItem,
    removeItem: removeRawStorageItem,
  };
}

/**
 * Reads a value from a legacy (non-namespaced) key and writes it into the
 * namespaced key so existing preferences survive migration. Returns true when
 * a legacy value was found and migrated.
 */
export function migrateLegacyKey(
  legacyKey: string,
  targetKey: StorageKey,
  schema: z.ZodTypeAny,
): boolean {
  const raw = readRaw(legacyKey);
  if (raw === null) return false;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!schema.safeParse(parsed).success) return false;
    writeRaw(targetKey, raw);
    removeRaw(legacyKey);
    return true;
  } catch {
    return false;
  }
}
