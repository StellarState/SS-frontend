export interface CollateralPositionHealth {
  required: number;
  posted: number;
  warning_ratio?: number | null;
  liquidation_ratio?: number | null;
  minimum_withdrawal_ratio?: number | null;
}

export function collateralRatio(health: CollateralPositionHealth): number | null {
  if (!Number.isFinite(health.required) || health.required <= 0 || !Number.isFinite(health.posted)) return null;
  return health.posted / health.required;
}

export function previewCollateralTopUp(health: CollateralPositionHealth, amount: number): number | null {
  const ratio = collateralRatio({ ...health, posted: health.posted + amount });
  return Number.isFinite(amount) && amount > 0 ? ratio : null;
}

export function canWithdrawCollateral(health: CollateralPositionHealth, amount: number): boolean {
  if (!Number.isFinite(amount) || amount <= 0 || health.minimum_withdrawal_ratio == null) return false;
  const resultingRatio = collateralRatio({ ...health, posted: health.posted - amount });
  return resultingRatio !== null && resultingRatio >= health.minimum_withdrawal_ratio;
}

export function collateralBandFromThresholds(
  ratio: number | null,
  thresholds: Pick<CollateralPositionHealth, "warning_ratio" | "liquidation_ratio">,
): "safe" | "warning" | "critical" | null {
  if (ratio === null || thresholds.warning_ratio == null || thresholds.liquidation_ratio == null) return null;
  if (ratio <= thresholds.liquidation_ratio) return "critical";
  if (ratio <= thresholds.warning_ratio) return "warning";
  return "safe";
}