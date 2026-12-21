#!/usr/bin/env node
/**
 * Design token guard (#855, #856).
 *
 * Fails when UI code:
 *   - hard-codes a hex colour instead of a theme token (#855), or
 *   - sets text smaller than the 12px minimum (#856).
 *
 * Runs in CI via `npm run lint:design`. Theme tokens themselves are defined as
 * CSS custom properties (`--token: #hex;`) and are allowed.
 *
 * Usage: node scripts/check-design-tokens.mjs [--json]
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCAN_DIRS = ["app", "components", "hooks"];
const EXTENSIONS = new Set([".ts", ".tsx", ".css"]);
const IGNORED_DIRS = new Set(["node_modules", ".next", "__tests__", "coverage"]);
const IGNORED_FILE = /\.(test|spec)\.(ts|tsx)$/;

export const MIN_FONT_PX = 12;
const ROOT_FONT_PX = 16;

// 6/8-digit hex anywhere, or 3/4-digit hex when quoted or in a Tailwind
// arbitrary value, so issue references such as "(#123)" are not flagged.
const HEX_COLOR =
  /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6})\b|["'`\[]#(?:[0-9a-fA-F]{3,4})["'`\]]/g;
const CSS_TOKEN_DEFINITION = /^\s*--[\w-]+\s*:/;

const TAILWIND_ARBITRARY_SIZE = /text-\[(\d*\.?\d+)(px|rem|em)\]/g;
const JS_FONT_SIZE = /fontSize\s*[:=]\s*\{?\s*["'`]?(\d*\.?\d+)(px|rem|em)?["'`]?/g;
const CSS_FONT_SIZE = /font-size\s*:\s*(\d*\.?\d+)(px|rem|em)\b/g;

function toPx(value, unit) {
  const n = Number(value);
  if (unit === "rem" || unit === "em") return n * ROOT_FONT_PX;
  return n;
}

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (IGNORED_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      yield* walk(full);
    } else if (EXTENSIONS.has(extname(name)) && !IGNORED_FILE.test(name)) {
      yield full;
    }
  }
}

function isCommentLine(line) {
  const t = line.trim();
  return t.startsWith("//") || t.startsWith("*") || t.startsWith("/*");
}

/** Returns the violations found in one file's source text. */
export function checkSource(source, file) {
  const violations = [];
  const isCss = file.endsWith(".css");
  source.split(/\r?\n/).forEach((line, index) => {
    if (isCommentLine(line)) return;
    const at = { file, line: index + 1 };

    if (!(isCss && CSS_TOKEN_DEFINITION.test(line))) {
      for (const match of line.matchAll(HEX_COLOR)) {
        violations.push({
          ...at,
          rule: "no-hex-color",
          message: `Hard-coded colour ${match[0].replace(/["'`[\]]/g, "")}: use a theme token (see docs/THEME_TOKENS.md).`,
        });
      }
    }

    const sizePatterns = isCss ? [CSS_FONT_SIZE] : [TAILWIND_ARBITRARY_SIZE, JS_FONT_SIZE];
    for (const pattern of sizePatterns) {
      for (const match of line.matchAll(pattern)) {
        const px = toPx(match[1], match[2] ?? "px");
        if (px < MIN_FONT_PX) {
          violations.push({
            ...at,
            rule: "min-font-size",
            message: `Text size ${match[0]} is below the ${MIN_FONT_PX}px minimum: use text-xs or larger.`,
          });
        }
      }
    }
  });
  return violations;
}

export function run(root = ROOT) {
  const violations = [];
  for (const dir of SCAN_DIRS) {
    for (const file of walk(join(root, dir))) {
      const rel = relative(root, file).split(sep).join("/");
      violations.push(...checkSource(readFileSync(file, "utf8"), rel));
    }
  }
  return violations;
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  const violations = run();
  if (process.argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify(violations, null, 2)}\n`);
  } else if (violations.length === 0) {
    process.stdout.write("Design token check passed: no hex colours or sub-12px text.\n");
  } else {
    for (const v of violations) {
      process.stderr.write(`${v.file}:${v.line}  [${v.rule}] ${v.message}\n`);
    }
    process.stderr.write(`\n${violations.length} design token violation(s).\n`);
  }
  process.exitCode = violations.length > 0 ? 1 : 0;
}
