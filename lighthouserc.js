/**
 * Lighthouse CI configuration (#879).
 *
 * Budgets live in perf/budgets.json so the CI assertion and the PR report
 * share one source of truth. Exceeding any budget fails the check.
 */
const budgets = require("./perf/budgets.json");

const BASE_URL = process.env.LHCI_BASE_URL || "http://localhost:3000";

const assertions = {};
for (const [audit, rule] of Object.entries(budgets.metrics)) {
  if (audit.startsWith("categories:")) {
    assertions[audit] = ["error", { minScore: rule.min, aggregationMethod: "median-run" }];
  } else {
    assertions[audit] = ["error", { maxNumericValue: rule.max, aggregationMethod: "median-run" }];
  }
}
for (const [type, rule] of Object.entries(budgets.resources)) {
  assertions[`resource-summary:${type}:size`] = ["error", { maxNumericValue: rule.max, aggregationMethod: "median-run" }];
}

module.exports = {
  ci: {
    collect: {
      startServerCommand: "npm run start",
      startServerReadyPattern: "Ready|started server|Local:",
      startServerReadyTimeout: 60000,
      url: budgets.pages.map((path) => `${BASE_URL}${path}`),
      numberOfRuns: 3,
      settings: {
        preset: "desktop",
        // The API is not reachable in CI; measure the shell and its assets.
        skipAudits: ["uses-http2"],
      },
    },
    assert: { assertions },
    upload: {
      target: "filesystem",
      outputDir: ".lighthouseci/reports",
    },
  },
};
