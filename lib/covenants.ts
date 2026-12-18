export type CovenantDirection = "minimum" | "maximum";
export type CovenantState = "healthy" | "warning" | "cure_period" | "breach";

export interface CovenantMetric {
  id: string;
  name: string;
  unit: string;
  threshold: number;
  currentValue: number;
  direction: CovenantDirection;
  warningBuffer: number;
  testedAt: string;
  cureDeadline?: string | null;
}

export interface CovenantEvaluation {
  state: CovenantState;
  headroom: number;
  breached: boolean;
}

export function evaluateCovenant(
  covenant: CovenantMetric,
  now: number = Date.now(),
): CovenantEvaluation {
  const headroom = covenant.direction === "minimum"
    ? covenant.currentValue - covenant.threshold
    : covenant.threshold - covenant.currentValue;
  const breached = headroom < 0;

  if (breached) {
    const cureDeadline = covenant.cureDeadline ? Date.parse(covenant.cureDeadline) : NaN;
    return {
      state: Number.isFinite(cureDeadline) && cureDeadline > now ? "cure_period" : "breach",
      headroom,
      breached: true,
    };
  }

  const warningDistance = Math.abs(covenant.threshold) * Math.max(0, covenant.warningBuffer);
  return {
    state: headroom <= warningDistance ? "warning" : "healthy",
    headroom,
    breached: false,
  };
}
