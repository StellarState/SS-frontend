/* eslint-disable no-console */
/**
 * Translation catalog check (#843).
 *
 * - Fails when any locale catalog is missing a key from the English catalog,
 *   or has an extra key that English does not define.
 * - Fails when code uses a translation key that no catalog defines.
 * - Reports catalog keys that code never references (report only).
 *
 * Run with `npm run check:i18n`.
 */
const fs = require("fs");
const path = require("path");

const DEFAULT_LOCALES = ["en", "es", "fr"];
const DEFAULT_CODE_DIRS = ["app", "components", "hooks", "lib", "src"];
const IGNORED_DIRS = new Set(["node_modules", ".next", "coverage", ".git", "dist"]);
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function flatten(obj, prefix = "", out = new Set()) {
  for (const key of Object.keys(obj || {})) {
    const value = obj[key];
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flatten(value, fullKey, out);
    } else {
      out.add(fullKey);
    }
  }
  return out;
}

function loadCatalog(root, lang) {
  const file = path.join(root, "src", "locales", lang, "common.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function collectCodeFiles(root, codeDirs) {
  const files = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        walk(full);
      } else if (
        /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
        !/\.(test|spec)\./.test(entry.name) &&
        !full.includes(`${path.sep}__tests__${path.sep}`)
      ) {
        files.push(full);
      }
    }
  };
  for (const dir of codeDirs) walk(path.join(root, dir));
  return files;
}

// Static translation calls. Dynamic keys (template strings with ${...}) are
// skipped on purpose: they cannot be verified statically.
const KEY_PATTERNS = [
  /\b(?:i18n\.)?t\(\s*(['"`])([^'"`$]+)\1/g,
  /\btranslate\(\s*(['"`])([^'"`$]+)\1/g,
  /\bi18nKey\s*=\s*(['"])([^'"]+)\1/g,
];

function extractUsedKeys(files) {
  const used = new Set();
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const pattern of KEY_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(source)) !== null) {
        const key = match[2];
        // Skip obvious non-translation calls such as `t("some sentence")`.
        if (!/^[A-Za-z0-9_.-]+$/.test(key)) continue;
        used.add(key);
      }
    }
  }
  return used;
}

function baseKey(key) {
  return key.replace(PLURAL_SUFFIX, "");
}

function isDefined(key, keys) {
  if (keys.has(key)) return true;
  for (const candidate of keys) {
    if (candidate.startsWith(`${key}_`) && PLURAL_SUFFIX.test(candidate)) {
      return true;
    }
  }
  return false;
}

function checkI18n(options = {}) {
  const root = options.root || path.resolve(__dirname, "..");
  const locales = options.locales || DEFAULT_LOCALES;
  const codeDirs = options.codeDirs || DEFAULT_CODE_DIRS;
  const errors = [];
  const warnings = [];

  const keySets = {};
  for (const lang of locales) {
    keySets[lang] = flatten(loadCatalog(root, lang));
  }

  const base = keySets[locales[0]];
  for (const lang of locales.slice(1)) {
    const missing = [...base].filter((key) => !keySets[lang].has(key));
    const extra = [...keySets[lang]].filter((key) => !base.has(key));
    if (missing.length) {
      errors.push(`${lang} catalog is missing keys:\n  ${missing.join("\n  ")}`);
    }
    if (extra.length) {
      errors.push(`${lang} catalog has keys not in ${locales[0]}:\n  ${extra.join("\n  ")}`);
    }
  }

  const used = extractUsedKeys(collectCodeFiles(root, codeDirs));
  const undefinedKeys = [...used].filter((key) => !isDefined(key, base));
  if (undefinedKeys.length) {
    errors.push(
      `Keys used in code but not defined:\n  ${undefinedKeys.join("\n  ")}`
    );
  }

  const usedBases = new Set([...used].map(baseKey));
  const unused = [...base].filter(
    (key) => !used.has(key) && !usedBases.has(baseKey(key))
  );
  if (unused.length) {
    warnings.push(
      `${unused.length} defined keys are unused (report only):\n  ${unused.join("\n  ")}`
    );
  }

  return { errors, warnings, keyCount: base.size, usedCount: used.size };
}

function main() {
  const result = checkI18n();
  for (const warning of result.warnings) console.warn(`[i18n] ${warning}`);
  if (result.errors.length) {
    for (const error of result.errors) console.error(`[i18n] ${error}`);
    console.error(`\n[i18n] check failed with ${result.errors.length} error(s).`);
    process.exitCode = 1;
    return;
  }
  console.log(
    `[i18n] check passed. ${result.keyCount} keys, ${result.usedCount} used.`
  );
}

if (require.main === module) main();

module.exports = { checkI18n, flatten, extractUsedKeys };
