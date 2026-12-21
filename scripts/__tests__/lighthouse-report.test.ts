import { describe, it, expect } from "vitest";
import budgets from "../../perf/budgets.json";
import {
  budgetRules,
  extractMetrics,
  median,
  renderMarkdown,
  summarise,
  withinBudget,
} from "../lighthouse-report.mjs";

function lhr(url: string, overrides: { score?: number; lcp?: number; js?: number } = {}) {
  return {
    finalDisplayedUrl: url,
    categories: { performance: { score: overrides.score ?? 0.95 } },
    audits: {
      "first-contentful-paint": { numericValue: 900 },
      "largest-contentful-paint": { numericValue: overrides.lcp ?? 1500 },
      "total-blocking-time": { numericValue: 50 },
      "cumulative-layout-shift": { numericValue: 0.01 },
      "resource-summary": {
        details: {
          items: [
            { resourceType: "script", transferSize: overrides.js ?? 300_000 },
            { resourceType: "total", transferSize: 800_000 },
          ],
        },
      },
    },
  };
}

describe("scripts/lighthouse-report", () => {
  it("defines budgets for the key public pages", () => {
    expect(budgets.pages).toEqual(expect.arrayContaining(["/", "/marketplace"]));
    expect(budgets.metrics["largest-contentful-paint"].max).toBe(2500);
    expect(budgets.metrics["cumulative-layout-shift"].max).toBe(0.1);
  });

  it("takes medians", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("extracts budgeted metrics and resource sizes", () => {
    const values = extractMetrics(lhr("http://localhost:3000/"), budgets);
    expect(values["categories:performance"]).toBe(0.95);
    expect(values["largest-contentful-paint"]).toBe(1500);
    expect(values["resource:script"]).toBe(300_000);
  });

  it("groups runs by page and uses the median run", () => {
    const pages = summarise(
      [
        lhr("http://localhost:3000/marketplace", { lcp: 1000 }),
        lhr("http://localhost:3000/marketplace", { lcp: 3000 }),
        lhr("http://localhost:3000/marketplace", { lcp: 2000 }),
      ],
      budgets,
    );
    expect(pages["/marketplace"]["largest-contentful-paint"]).toBe(2000);
  });

  it("checks min and max budgets", () => {
    const rules = budgetRules(budgets);
    expect(withinBudget(0.79, rules["categories:performance"])).toBe(false);
    expect(withinBudget(0.8, rules["categories:performance"])).toBe(true);
    expect(withinBudget(2501, rules["largest-contentful-paint"])).toBe(false);
    expect(withinBudget(null, rules["largest-contentful-paint"])).toBeNull();
  });

  it("reports failures and deltas against the baseline", () => {
    const pages = summarise([lhr("http://localhost:3000/", { lcp: 3000, js: 600_000 })], budgets);
    const baseline = { recordedAt: "2026-12-01", commit: "abcdef1234", pages: { "/": { "largest-contentful-paint": 2000 } } };
    const { failures, markdown } = renderMarkdown(pages, budgets, baseline);
    expect(failures).toBe(2);
    expect(markdown).toContain("<!-- lighthouse-report -->");
    expect(markdown).toContain("❌ 3000 ms (+1000 ms)");
    expect(markdown).toContain("2026-12-01");
  });

  it("says when no baseline exists", () => {
    const pages = summarise([lhr("http://localhost:3000/")], budgets);
    const { failures, markdown } = renderMarkdown(pages, budgets, null);
    expect(failures).toBe(0);
    expect(markdown).toContain("No baseline recorded yet");
  });
});
