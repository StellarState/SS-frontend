/**
 * User session scoping for cached data (#835).
 *
 * React Query keeps everything it has fetched in memory for the life of the
 * tab. Without clearing it, one account's portfolio, KYC status or drafts can
 * render (or be reused) after logout or after another wallet connects.
 *
 * This module defines which cache entries are public (safe to keep across
 * accounts), how user-scoped keys carry the account they belong to, and the
 * single reset routine run on logout and on wallet switch.
 */

import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { STORAGE_KEYS, removeStorageItem } from "@/lib/storage";

/** Placeholder used in user-scoped keys when no account is connected. */
export const ANONYMOUS_SCOPE = "anonymous";

/**
 * Query key roots that hold public, account-independent data. Anything not
 * listed here is treated as user-scoped and dropped on an account change.
 */
export const PUBLIC_QUERY_ROOTS: ReadonlySet<string> = new Set([
  "invoices",
  "invoice",
  "invoice-detail",
  "invoice-funding",
  "invoice-funding-progress",
  "invoice-funding-depth",
  "invoice-demand-metrics",
  "invoice-leaderboard",
  "invoice-returns",
  "secondary-market",
  "recommended-invoices",
  "platform-status",
  "public-trust-config",
  "fx-rate",
  "funding-pace",
  "dynamic-yield",
  "listing-fee",
  "issuer-reputation",
  "issuer-credit-score",
  "creator-profile",
  "key-ratings",
  "ipfs-document",
  "ipfs-cid-verification",
  "announcement-content",
  "campaigns",
  "debtor-status",
  "attestations",
  "curve-migrations",
]);

/**
 * Keys below a public root that still belong to one account, such as the
 * user's own secondary-market listings.
 */
const USER_SCOPED_SUBKEYS: ReadonlyArray<readonly string[]> = [
  ["secondary-market", "my-listings"],
];

/** Local storage entries that hold per-account state or unsaved drafts. */
export const USER_SCOPED_STORAGE_KEYS = [
  STORAGE_KEYS.taxProfile,
  STORAGE_KEYS.destinations,
  STORAGE_KEYS.savingsGoals,
  STORAGE_KEYS.savedViews,
  STORAGE_KEYS.suitability,
  STORAGE_KEYS.discussion,
  STORAGE_KEYS.governanceDelegation,
  STORAGE_KEYS.bulkPayment,
  STORAGE_KEYS.alertPreferences,
  STORAGE_KEYS.agreement,
] as const;

/** Prefixes of local storage entries holding unsaved per-account drafts. */
export const DRAFT_STORAGE_PREFIXES = ["ss:1:draft", "ss_wallet_recovery_draft"] as const;

/** Builds a query key that records the account the data belongs to. */
export function userScopedKey<const T extends readonly unknown[]>(
  base: T,
  account: string | null | undefined,
): readonly [...T, string] {
  return [...base, account || ANONYMOUS_SCOPE] as const;
}

function startsWith(key: QueryKey, prefix: readonly string[]): boolean {
  return prefix.every((part, i) => key[i] === part);
}

/** True when the key holds public data that may survive an account change. */
export function isPublicQueryKey(key: QueryKey): boolean {
  const root = key[0];
  if (typeof root !== "string" || !PUBLIC_QUERY_ROOTS.has(root)) return false;
  return !USER_SCOPED_SUBKEYS.some((prefix) => startsWith(key, prefix));
}

const isUserScopedQuery = (query: Query): boolean => !isPublicQueryKey(query.queryKey);

// ---------------------------------------------------------------------------
// Session epoch: lets async work started for one account detect that the
// account has changed before it applies its result.
// ---------------------------------------------------------------------------

let sessionEpoch = 0;
type ResetListener = () => void;
const resetListeners = new Set<ResetListener>();

export function getSessionEpoch(): number {
  return sessionEpoch;
}

/** True when work captured at `epoch` still belongs to the current account. */
export function isCurrentSession(epoch: number): boolean {
  return epoch === sessionEpoch;
}

/**
 * Registers a callback run whenever the user session resets, so contexts and
 * hooks holding per-account state can clear it. Returns an unsubscribe.
 */
export function onSessionReset(listener: ResetListener): () => void {
  resetListeners.add(listener);
  return () => {
    resetListeners.delete(listener);
  };
}

function clearUserStorage(): void {
  for (const key of USER_SCOPED_STORAGE_KEYS) removeStorageItem(key);
  try {
    if (typeof window === "undefined") return;
    const storage = window.localStorage;
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && DRAFT_STORAGE_PREFIXES.some((p) => key.startsWith(p))) doomed.push(key);
    }
    for (const key of doomed) storage.removeItem(key);
  } catch {
    // Storage may be unavailable (private mode); nothing to clear.
  }
}

/**
 * Clears everything that belongs to the previous account:
 *  - cancels its in-flight queries so late responses are discarded,
 *  - removes its cached queries and pending mutations,
 *  - wipes per-account local storage and drafts,
 *  - notifies subscribed contexts so they reset their state.
 *
 * Public marketplace data is kept so it stays usable without a refetch.
 */
export function resetUserSession(queryClient: QueryClient): void {
  sessionEpoch += 1;
  void queryClient.cancelQueries({ predicate: isUserScopedQuery });
  queryClient.removeQueries({ predicate: isUserScopedQuery });
  queryClient.getMutationCache().clear();
  clearUserStorage();
  for (const listener of Array.from(resetListeners)) {
    try {
      listener();
    } catch {
      // One faulty listener must not stop the rest from resetting.
    }
  }
}
