import { describe, it, expect } from "vitest";
import { DEFAULT_MIN_INVESTMENT } from "../invoiceDefaults";

describe("lib/invoiceDefaults", () => {
  it("falls back to a 1 XLM minimum investment", () => {
    expect(DEFAULT_MIN_INVESTMENT).toBe(1);
  });

  it("is a positive finite amount so the invest CTA can render", () => {
    expect(Number.isFinite(DEFAULT_MIN_INVESTMENT)).toBe(true);
    expect(DEFAULT_MIN_INVESTMENT).toBeGreaterThan(0);
  });
});
