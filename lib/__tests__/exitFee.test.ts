import { describe, it, expect } from "vitest";
import { EXIT_PREVIEW_REFETCH_MS, HIGH_EXIT_FEE_PERCENT, isHighExitFee } from "../exitFee";

describe("lib/exitFee", () => {
  it("uses a 2% threshold and a 15s preview refresh", () => {
    expect(HIGH_EXIT_FEE_PERCENT).toBe(2);
    expect(EXIT_PREVIEW_REFETCH_MS).toBe(15_000);
  });

  it("is not high at or below the threshold", () => {
    expect(isHighExitFee(0, false)).toBe(false);
    expect(isHighExitFee(2, false)).toBe(false);
  });

  it("is high just above the threshold and for large fees", () => {
    expect(isHighExitFee(2.0001, false)).toBe(true);
    expect(isHighExitFee(100, false)).toBe(true);
  });

  it("is never high when the fee is waived", () => {
    expect(isHighExitFee(50, true)).toBe(false);
  });

  it("does not flag invalid fee values", () => {
    expect(isHighExitFee(Number.NaN, false)).toBe(false);
    expect(isHighExitFee(-5, false)).toBe(false);
  });
});
