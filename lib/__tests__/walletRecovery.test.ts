import { describe, expect, it } from "vitest";
import {
  activateRecoveryAddress,
  beginRecoveryAddressCooldown,
  getRecoveryCooldown,
  getRecoveryReadiness,
  type WalletRecoverySettings,
} from "@/lib/walletRecovery";

const emptySettings: WalletRecoverySettings = {
  secondaryWallet: null,
  recoveryAddress: null,
  pendingRecoveryAddress: null,
  cooldownStartedAt: null,
};

describe("wallet recovery readiness and cooldown", () => {
  it("scores the two configured recovery controls", () => {
    expect(getRecoveryReadiness(emptySettings).score).toBe(0);
    expect(getRecoveryReadiness({ ...emptySettings, secondaryWallet: "GSECONDARY" }).score).toBe(50);
    expect(getRecoveryReadiness({
      ...emptySettings,
      secondaryWallet: "GSECONDARY",
      recoveryAddress: "GRECOVERY",
    }).score).toBe(100);
  });

  it("holds a new recovery address until its cooldown expires", () => {
    const startedAt = Date.parse("2026-12-01T00:00:00.000Z");
    const pending = beginRecoveryAddressCooldown(emptySettings, "GNEWADDRESS", startedAt);
    expect(getRecoveryCooldown(pending, startedAt + 47 * 60 * 60 * 1000).isReady).toBe(false);
    expect(() => activateRecoveryAddress(pending, startedAt + 47 * 60 * 60 * 1000)).toThrow();
    const active = activateRecoveryAddress(pending, startedAt + 48 * 60 * 60 * 1000);
    expect(active.recoveryAddress).toBe("GNEWADDRESS");
    expect(active.pendingRecoveryAddress).toBeNull();
  });
});