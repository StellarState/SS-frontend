import { describe, expect, it } from "vitest";
import { canRetryPayout } from "@/lib/adminPayoutRules";

describe("payout retry limits", () => {
  it("allows retry only below the server-provided attempt limit", () => {
    expect(canRetryPayout({ attempt_count: 1, max_attempts: 3, requires_escalation: false })).toBe(true);
    expect(canRetryPayout({ attempt_count: 3, max_attempts: 3, requires_escalation: false })).toBe(false);
    expect(canRetryPayout({ attempt_count: 1, max_attempts: 3, requires_escalation: true })).toBe(false);
  });
});