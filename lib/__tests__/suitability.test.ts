import { describe, expect, it } from "vitest";
import {
  QUESTIONS,
  canInvestInGrade,
  computeSuitabilityTier,
  isAssessmentExpired,
  isComplete,
  scoreAnswers,
  type Answers,
  type SuitabilityAssessment,
  type SuitabilityTier,
} from "../suitability";

/** Every combination of answers (3^4 = 81). */
function allCombinations(): Answers[] {
  let combos: Answers[] = [{}];
  for (const q of QUESTIONS) {
    combos = combos.flatMap((a) => q.options.map((o) => ({ ...a, [q.id]: o.value })));
  }
  return combos;
}

describe("computeSuitabilityTier", () => {
  it("covers every answer combination with the expected band", () => {
    const combos = allCombinations();
    expect(combos).toHaveLength(81);
    for (const answers of combos) {
      const score = scoreAnswers(answers);
      let expected: SuitabilityTier =
        score <= 2 ? "conservative" : score <= 5 ? "moderate" : "aggressive";
      if (answers.tolerance === "sell" && expected === "aggressive") expected = "moderate";
      expect(computeSuitabilityTier(answers)).toBe(expected);
    }
  });

  it("maps the extremes", () => {
    expect(
      computeSuitabilityTier({ experience: "none", tolerance: "sell", income: "under5", horizon: "short" }),
    ).toBe("conservative");
    expect(
      computeSuitabilityTier({ experience: "extensive", tolerance: "buy", income: "over15", horizon: "long" }),
    ).toBe("aggressive");
  });

  it("caps panic-sellers at moderate", () => {
    expect(
      computeSuitabilityTier({ experience: "extensive", tolerance: "sell", income: "over15", horizon: "long" }),
    ).toBe("moderate");
  });

  it("rejects incomplete answers", () => {
    expect(isComplete({ experience: "none" })).toBe(false);
    expect(() => computeSuitabilityTier({ experience: "none" })).toThrow(/Missing or invalid answer/);
  });
});

describe("canInvestInGrade", () => {
  it("does not gate unrated invoices", () => {
    expect(canInvestInGrade(null, undefined)).toBe(true);
  });

  it("gates grades by minimum tier", () => {
    expect(canInvestInGrade("conservative", "A")).toBe(true);
    expect(canInvestInGrade("conservative", "B")).toBe(true);
    expect(canInvestInGrade("conservative", "C")).toBe(false);
    expect(canInvestInGrade("moderate", "C")).toBe(true);
    expect(canInvestInGrade("moderate", "D")).toBe(false);
    expect(canInvestInGrade("aggressive", "D")).toBe(true);
  });

  it("treats a missing profile as conservative", () => {
    expect(canInvestInGrade(null, "B")).toBe(true);
    expect(canInvestInGrade(null, "C")).toBe(false);
  });

  it("blocks every investment when the assessment has expired", () => {
    expect(canInvestInGrade("aggressive", "A", true)).toBe(false);
    expect(canInvestInGrade("aggressive", undefined, true)).toBe(false);
    expect(canInvestInGrade("aggressive", "A", false)).toBe(true);
  });
});

describe("assessment expiry (#828)", () => {
  const assessment: SuitabilityAssessment = {
    tier: "moderate",
    score: 4,
    assessedAt: "2026-01-01T00:00:00Z",
    expiresAt: "2026-07-01T00:00:00Z",
  };

  it("is not expired before the expiry timestamp", () => {
    expect(isAssessmentExpired(assessment, Date.parse("2026-06-30T23:59:59Z"))).toBe(false);
  });

  it("is expired once the expiry timestamp has passed", () => {
    expect(isAssessmentExpired(assessment, Date.parse("2026-07-01T00:00:01Z"))).toBe(true);
    expect(isAssessmentExpired(assessment, Date.parse("2027-01-01T00:00:00Z"))).toBe(true);
  });

  it("treats a missing assessment as not expired", () => {
    expect(isAssessmentExpired(null)).toBe(false);
    expect(isAssessmentExpired(undefined)).toBe(false);
  });
});
