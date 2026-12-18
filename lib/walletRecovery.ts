export const RECOVERY_COOLDOWN_HOURS = 48;

export interface WalletRecoverySettings {
  secondaryWallet: string | null;
  recoveryAddress: string | null;
  pendingRecoveryAddress: string | null;
  cooldownStartedAt: string | null;
}

export interface RecoveryReadiness {
  score: number;
  secondaryWalletConfigured: boolean;
  recoveryAddressConfigured: boolean;
}

export interface RecoveryCooldown {
  readyAt: number | null;
  remainingMs: number;
  isReady: boolean;
}

export function getRecoveryReadiness(settings: WalletRecoverySettings): RecoveryReadiness {
  const secondaryWalletConfigured = Boolean(settings.secondaryWallet?.trim());
  const recoveryAddressConfigured = Boolean(settings.recoveryAddress?.trim());
  const completed = Number(secondaryWalletConfigured) + Number(recoveryAddressConfigured);

  return {
    score: completed * 50,
    secondaryWalletConfigured,
    recoveryAddressConfigured,
  };
}

export function getRecoveryCooldown(
  settings: WalletRecoverySettings,
  now: number = Date.now(),
  cooldownHours: number = RECOVERY_COOLDOWN_HOURS,
): RecoveryCooldown {
  if (!settings.pendingRecoveryAddress || !settings.cooldownStartedAt) {
    return { readyAt: null, remainingMs: 0, isReady: false };
  }

  const startedAt = Date.parse(settings.cooldownStartedAt);
  if (!Number.isFinite(startedAt)) {
    return { readyAt: null, remainingMs: 0, isReady: false };
  }

  const readyAt = startedAt + cooldownHours * 60 * 60 * 1000;
  return {
    readyAt,
    remainingMs: Math.max(0, readyAt - now),
    isReady: now >= readyAt,
  };
}

export function beginRecoveryAddressCooldown(
  settings: WalletRecoverySettings,
  newAddress: string,
  now: number = Date.now(),
): WalletRecoverySettings {
  return {
    ...settings,
    pendingRecoveryAddress: newAddress.trim(),
    cooldownStartedAt: new Date(now).toISOString(),
  };
}

export function activateRecoveryAddress(
  settings: WalletRecoverySettings,
  now: number = Date.now(),
): WalletRecoverySettings {
  if (!settings.pendingRecoveryAddress || !getRecoveryCooldown(settings, now).isReady) {
    throw new Error("Recovery address cooldown has not completed");
  }

  return {
    ...settings,
    recoveryAddress: settings.pendingRecoveryAddress,
    pendingRecoveryAddress: null,
    cooldownStartedAt: null,
  };
}