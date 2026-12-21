"use client";

import { useOptionalAuth } from "@/context/AuthContext";
import { useWallet } from "@/context/WalletContext";

/**
 * The account that user-scoped data belongs to (#835): the connected wallet,
 * falling back to the signed-in address. Used in query keys so data cached
 * for one account is never served to another.
 */
export function useSessionAccount(): string | null {
  const { address: walletAddress } = useWallet();
  const auth = useOptionalAuth();
  return walletAddress ?? auth?.address ?? null;
}
