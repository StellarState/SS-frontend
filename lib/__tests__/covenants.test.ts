import { describe, expect, it } from "vitest";
import { evaluateCovenant, type CovenantMetric } from "@/lib/covenants";

const metric: CovenantMetric = {
  id: "dscr",
  name: "Debt service coverage",
  unit: "x",
  threshold: 1.25,
  currentValue: 1.5,
  direction: "minimum",
  warningBuffer: 0.1,
  testedAt: "2026-12-01T00:00:00.000Z",
};

describe("evaluateCovenant", () => {
  it("marks a covenant healthy outside its warning buffer", () => {
    expect(evaluateCovenant(metric).state).toBe("healthy");
  });

  it("warns when headroom enters the configured buffer", () => {
    expect(evaluateCovenant({ ...metric, currentValue: 1.3 }).state).toBe("warning");
  });

  it("distinguishes an active cure window from an expired breach", () => {
    const breached = { ...metric, currentValue: 1.1, cureDeadline: "2026-12-20T00:00:00.000Z" };
    expect(evaluateCovenant(breached, Date.parse("2026-12-18T00:00:00.000Z")).state).toBe("cure_period");
    expect(evaluateCovenant(breached, Date.parse("2026-12-21T00:00:00.000Z")).state).toBe("breach");
  });

  it("applies maximum thresholds in the opposite direction", () => {
    const leverage = { ...metric, threshold: 3.5, currentValue: 3, direction: "maximum" as const };
    expect(evaluateCovenant(leverage).state).toBe("healthy");
    expect(evaluateCovenant({ ...leverage, currentValue: 3.7 }).breached).toBe(true);
  });
});