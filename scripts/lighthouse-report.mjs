#!/usr/bin/env node
/**
 * Summarise Lighthouse CI runs against the performance budgets (#879).
 *
 * Reads every `.lighthouseci/lhr-*.json` written by `lhci collect`, takes the
 * median of each metric per page, compares it with perf/budgets.json and the
 * recorded baseline (perf/lighthouse-baseline.json), and writes a Markdown
 * report for the pull request.
 *
 * Usage:
 *   node scripts/lighthouse-report.mjs [--out lighthouse-report.md] [--write-baseline]
 *
 * --write-baseline stores the medians as the new baseline (run on `dev`).
 */

import { existsSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LHCI_DIR = join(ROOT, ".lighthouseci");
const BUDGETS_PATH = join(ROOT, "perf", "budgets.json");
const BASELINE_PATH = join(ROOT, "perf", "lighthouse-baseline.json");

export function median(values) {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pathOf(url) {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return url;
  }
}

/** Extracts the budgeted values from one Lighthouse result. */
export function extractMetrics(lhr, budgets) {
  const values = {};
  for (const key of Object.keys(budgets.metrics)) {
    if (key.startsWith("categories:")) {
      values[key] = lhr.categories?.[key.slice("categories:".length)]?.score ?? null;
    } else {
      values[key] = lhr.audits?.[key]?.numericValue ?? null;
    }
  }
  const items = lhr.audits?.["resource-summary"]?.details?.items ?? [];
  for (const type of Object.keys(budgets.resources)) {
    values[`resource:${type}`] = items.find((i) => i.resourceType === type)?.transferSize ?? null;
  }
  return values;
}

/** Groups runs by page path and takes the median of every metric. */
export function summarise(lhrs, budgets) {
  const byPage = new Map();
  for (const lhr of lhrs) {
    const page = pathOf(lhr.finalDisplayedUrl ?? lhr.finalUrl ?? lhr.requestedUrl);
    if (!byPage.has(page)) byPage.set(page, []);
    byPage.get(page).push(extractMetrics(lhr, budgets));
  }
  const pages = {};
  for (const [page, runs] of byPage) {
    pages[page] = {};
    for (const key of Object.keys(runs[0])) pages[page][key] = median(runs.map((r) => r[key]));
  }
  return pages;
}

/** Budget rules keyed like the summary, with min/max and a label. */
export function budgetRules(budgets) {
  const rules = {};
  for (const [key, rule] of Object.entries(budgets.metrics)) rules[key] = rule;
  for (const [type, rule] of Object.entries(budgets.resources)) rules[`resource:${type}`] = { ...rule, unit: "bytes" };
  return rules;
}

export function withinBudget(value, rule) {
  if (value === null || value === undefined) return null;
  if (rule.min !== undefined && value < rule.min) return false;
  if (rule.max !== undefined && value > rule.max) return false;
  return true;
}

export function formatValue(value, rule) {
  if (value === null || value === undefined) return "n/a";
  if (rule.unit === "bytes") return `${(value / 1024).toFixed(0)} KB`;
  if (rule.unit === "ms") return `${Math.round(value)} ms`;
  if (rule.min !== undefined && rule.max === undefined && value <= 1) return `${Math.round(value * 100)}`;
  return value.toFixed(3);
}

function formatDelta(value, base, rule) {
  if (value === null || base === null || base === undefined) return "";
  const diff = value - base;
  if (Math.abs(diff) < 1e-9) return " (=)";
  const sign = diff > 0 ? "+" : "−";
  return ` (${sign}${formatValue(Math.abs(diff), rule)})`;
}

export function renderMarkdown(pages, budgets, baseline) {
  const rules = budgetRules(budgets);
  const keys = Object.keys(rules);
  const header = `| Page | ${keys.map((k) => rules[k].label).join(" | ")} |`;
  const divider = `|---|${keys.map(() => "---").join("|")}|`;
  let failures = 0;
  const rows = Object.keys(pages)
    .sort()
    .map((page) => {
      const cells = keys.map((key) => {
        const value = pages[page][key];
        const ok = withinBudget(value, rules[key]);
        if (ok === false) failures += 1;
        const icon = ok === null ? "⚪" : ok ? "✅" : "❌";
        const base = baseline?.pages?.[page]?.[key];
        return `${icon} ${formatValue(value, rules[key])}${formatDelta(value, base, rules[key])}`;
      });
      return `| \`${page}\` | ${cells.join(" | ")} |`;
    });
  const budgetsLine = keys
    .map((k) => `${rules[k].label} ${rules[k].min !== undefined ? "≥" : "≤"} ${formatValue(rules[k].min ?? rules[k].max, rules[k])}`)
    .join(" · ");
  const baselineLine = baseline?.recordedAt
    ? `Deltas are against the baseline recorded ${baseline.recordedAt}${baseline.commit ? ` at \`${baseline.commit.slice(0, 7)}\`` : ""}.`
    : "No baseline recorded yet: it is recorded by the first Lighthouse run on `dev`.";
  return {
    failures,
    markdown: [
      "<!-- lighthouse-report -->",
      `## Lighthouse ${failures === 0 ? "✅ within budget" : `❌ ${failures} budget(s) exceeded`}`,
      "",
      "Median of 3 desktop runs per page.",
      "",
      header,
      divider,
      ...rows,
      "",
      `**Budgets:** ${budgetsLine}`,
      "",
      baselineLine,
      "",
      "How to investigate a failure: see `docs/PERFORMANCE.md`.",
      "",
    ].join("\n"),
  };
}

function readLhrs() {
  if (!existsSync(LHCI_DIR)) return [];
  return readdirSync(LHCI_DIR)
    .filter((name) => /^lhr-.*\.json$/.test(name))
    .map((name) => JSON.parse(readFileSync(join(LHCI_DIR, name), "utf8")));
}

function main() {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  const out = outIndex >= 0 ? args[outIndex + 1] : join(ROOT, "lighthouse-report.md");
  const budgets = JSON.parse(readFileSync(BUDGETS_PATH, "utf8"));
  const baseline = existsSync(BASELINE_PATH) ? JSON.parse(readFileSync(BASELINE_PATH, "utf8")) : null;

  const lhrs = readLhrs();
  if (lhrs.length === 0) {
    process.stderr.write("No Lighthouse results found in .lighthouseci/. Run `lhci collect` first.\n");
    process.exitCode = 1;
    return;
  }

  const pages = summarise(lhrs, budgets);
  const { markdown, failures } = renderMarkdown(pages, budgets, baseline);
  writeFileSync(out, markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  process.stdout.write(markdown);

  if (args.includes("--write-baseline")) {
    const next = {
      recordedAt: new Date().toISOString().slice(0, 10),
      commit: process.env.GITHUB_SHA ?? null,
      preset: "desktop",
      runsPerPage: 3,
      pages,
    };
    writeFileSync(BASELINE_PATH, `${JSON.stringify(next, null, 2)}\n`);
    process.stdout.write(`\nBaseline written to perf/lighthouse-baseline.json\n`);
  }

  process.stdout.write(`\n${failures} budget(s) exceeded.\n`);
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) main();
