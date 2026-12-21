import { vi } from "vitest";
import type { AuthContextType } from "@/context/AuthContext";
import type { WalletContextValue } from "@/context/WalletContext";
import { truncateAddress } from "@/lib/stellar";

export const DEFAULT_TEST_WALLET_ADDRESS =
  "GTESTWALLETADDRESS123456789012345678901234567890123456";

/**
 * Create a typed `WalletContextValue` test double with Vitest spies.
 * Defaults to a connected testnet Freighter session; pass `{ isConnected: false, address: null, network: null, wallet: null }`
 * to simulate a disconnected wallet.
 */
export function createWalletDouble(
  overrides: Partial<WalletContextValue> = {},
): WalletContextValue {
  const isConnected = overrides.isConnected ?? true;
  const address =
    overrides.address !== undefined
      ? overrides.address
      : isConnected
        ? DEFAULT_TEST_WALLET_ADDRESS
        : null;
  const network =
    overrides.network !== undefined
      ? overrides.network
      : isConnected
        ? "testnet"
        : null;
  const wallet =
    overrides.wallet !== undefined
      ? overrides.wallet
      : isConnected
        ? "freighter"
        : null;

  return {
    address,
    network,
    wallet,
    isConnected,
    isConnecting: false,
    isInitializing: false,
    error: null,
    truncatedAddress:
      overrides.truncatedAddress !== undefined
        ? overrides.truncatedAddress
        : address
          ? truncateAddress(address)
          : null,
    connect: vi.fn<WalletContextValue["connect"]>().mockResolvedValue(true),
    disconnect: vi.fn<WalletContextValue["disconnect"]>(),
    refreshNetwork: vi
      .fn<WalletContextValue["refreshNetwork"]>()
      .mockResolvedValue(undefined),
    ...overrides,
  };
}

/**
 * Create a typed `AuthContextType` test double with Vitest spies.
 * Defaults to an authenticated session; pass `{ jwt: null, address: null }`
 * to simulate an unauthenticated user.
 */
export function createAuthDouble(
  overrides: Partial<AuthContextType> = {},
): AuthContextType {
  return {
    jwt: "test-jwt-token",
    address: DEFAULT_TEST_WALLET_ADDRESS,
    isConnecting: false,
    isInitializing: false,
    loginWithWallet: vi
      .fn<AuthContextType["loginWithWallet"]>()
      .mockResolvedValue(undefined),
    logout: vi.fn<AuthContextType["logout"]>(),
    ...overrides,
  };
}
