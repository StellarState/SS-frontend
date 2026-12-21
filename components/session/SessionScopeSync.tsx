"use client";

/**
 * Keeps cached data in step with the connected account (#835).
 *
 * When the wallet address changes (switch to another account, or disconnect)
 * the previous account's queries are cancelled and removed, per-account
 * storage and drafts are cleared, and an auth session issued for a different
 * address is ended. Public marketplace data is left in place.
 */

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@/context/WalletContext";
import { useOptionalAuth } from "@/context/AuthContext";
import { resetUserSession } from "@/lib/sessionScope";

export function SessionScopeSync(): null {
  const queryClient = useQueryClient();
  const { address, isInitializing } = useWallet();
  const auth = useOptionalAuth();
  const previous = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (isInitializing) return;
    const last = previous.current;
    previous.current = address;

    // First settled value: nothing cached for another account yet.
    if (last === undefined || last === address) return;
    if (last === null) return; // Connecting from signed-out: cache holds no user data.

    if (auth?.jwt && auth.address && auth.address !== address) {
      // The token belongs to the previous account; logout also resets the cache.
      auth.logout();
    } else {
      resetUserSession(queryClient);
    }
  }, [address, isInitializing, auth, queryClient]);

  return null;
}
