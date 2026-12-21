import type { Page } from "@playwright/test";

export interface FreighterMockOptions {
  /** Whether the Freighter extension is installed (default: `true`). */
  installed?: boolean;
  /** Whether Freighter reports an active connection (default: `true`). */
  connected?: boolean;
  /** Public key returned on access/public-key requests. */
  publicKey?: string;
  /** Network passphrase returned by `getNetwork` (default: `"TESTNET"`). */
  network?: "TESTNET" | "PUBLIC" | "FUTURENET";
  /** Reject `requestAccess` / `getPublicKey` with a user-declined error. */
  rejectAccess?: boolean;
  /** Reject `signTransaction` with a user-declined error. */
  rejectSign?: boolean;
  /** Signed XDR returned by `signTransaction`. */
  signedTransaction?: string;
}

export const DEFAULT_FREIGHTER_PUBLIC_KEY =
  "GTESTWALLETADDRESS123456789012345678901234567890123456";

/**
 * Install a reusable Freighter browser-extension mock on a Playwright `Page`.
 * Implements the `@stellar/freighter-api` `window.postMessage` protocol and
 * exposes `window.__mockFreighter` so tests can mutate failure states (e.g.
 * retry after rejection or disconnect mid-flow) without reloading the page.
 */
export async function installFreighterMock(
  page: Page,
  options: FreighterMockOptions = {},
): Promise<void> {
  const initialState = {
    installed: options.installed ?? true,
    connected: options.connected ?? true,
    publicKey: options.publicKey ?? DEFAULT_FREIGHTER_PUBLIC_KEY,
    network: options.network ?? "TESTNET",
    rejectAccess: options.rejectAccess ?? false,
    rejectSign: options.rejectSign ?? false,
    signedTransaction: options.signedTransaction ?? "AAAAAgAAAABMOCKSIGNEDXDR==",
  };

  await page.addInitScript((state) => {
    const mockState = { ...state };

    const syncGlobal = () => {
      if (mockState.installed) {
        (window as unknown as { freighter?: boolean }).freighter = mockState.connected;
      } else {
        delete (window as unknown as { freighter?: boolean }).freighter;
      }
    };

    syncGlobal();

    (window as unknown as { __mockFreighter?: unknown }).__mockFreighter = {
      setState(patch: Partial<typeof mockState>) {
        Object.assign(mockState, patch);
        syncGlobal();
      },
      getState() {
        return { ...mockState };
      },
    };

    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      const data = event.data as
        | { source?: string; messageId?: number; type?: string }
        | undefined;
      if (!data || data.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      if (!mockState.installed) return;

      const reply = (payload: Record<string, unknown>) => {
        window.postMessage(
          {
            source: "FREIGHTER_EXTERNAL_MSG_RESPONSE",
            messagedId: data.messageId,
            ...payload,
          },
          window.location.origin,
        );
      };

      switch (data.type) {
        case "REQUEST_CONNECTION_STATUS":
          reply({ isConnected: mockState.connected });
          break;
        case "REQUEST_ACCESS":
        case "REQUEST_PUBLIC_KEY":
          if (!mockState.connected && data.type === "REQUEST_PUBLIC_KEY") {
            reply({ publicKey: "", error: "Wallet disconnected" });
          } else if (mockState.rejectAccess) {
            reply({ publicKey: "", error: "User declined access" });
          } else {
            reply({ publicKey: mockState.publicKey, error: "" });
          }
          break;
        case "REQUEST_NETWORK":
          reply({ network: mockState.network, error: "" });
          break;
        case "REQUEST_NETWORK_DETAILS":
          reply({
            networkDetails: {
              network: mockState.network,
              networkName: mockState.network,
              networkUrl:
                mockState.network === "PUBLIC"
                  ? "https://horizon.stellar.org"
                  : "https://horizon-testnet.stellar.org",
              networkPassphrase:
                mockState.network === "PUBLIC"
                  ? "Public Global Stellar Network ; September 2015"
                  : "Test SDF Network ; September 2015",
            },
            error: "",
          });
          break;
        case "SUBMIT_TRANSACTION":
          if (!mockState.connected) {
            reply({ signedTransaction: "", error: "Wallet disconnected" });
          } else if (mockState.rejectSign) {
            reply({ signedTransaction: "", error: "User declined access" });
          } else {
            reply({ signedTransaction: mockState.signedTransaction, error: "" });
          }
          break;
        default:
          break;
      }
    });
  }, initialState);
}

/** Update the active Freighter mock state on the current page without reloading. */
export async function updateFreighterMock(
  page: Page,
  patch: Partial<FreighterMockOptions>,
): Promise<void> {
  await page.evaluate((next) => {
    const ctrl = (
      window as unknown as {
        __mockFreighter?: { setState: (p: Partial<FreighterMockOptions>) => void };
      }
    ).__mockFreighter;
    ctrl?.setState(next);
  }, patch);
}
