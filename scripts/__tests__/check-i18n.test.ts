import { describe, it, expect, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { checkI18n } = require("../check-i18n.js");

const tempRoots: string[] = [];

function makeFixture(catalogs: Record<string, unknown>, code: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-check-"));
  tempRoots.push(root);
  for (const [lang, catalog] of Object.entries(catalogs)) {
    const dir = path.join(root, "src", "locales", lang);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "common.json"), JSON.stringify(catalog));
  }
  const appDir = path.join(root, "app");
  fs.mkdirSync(appDir, { recursive: true });
  fs.writeFileSync(path.join(appDir, "page.tsx"), code);
  return root;
}

const baseCatalog = {
  nav: { title: "Home" },
  items: { count_one: "{{count}} item", count_other: "{{count}} items" },
  extra: { unused: "Never used" },
};

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("check-i18n script (#843)", () => {
  it("passes when catalogs match and accepts plural families", () => {
    const root = makeFixture(
      { en: baseCatalog, es: baseCatalog, fr: baseCatalog },
      'export const x = t("nav.title"); const y = t("items.count", { count: 2 });'
    );
    const result = checkI18n({ root, codeDirs: ["app"] });
    expect(result.errors).toEqual([]);
    expect(result.warnings.join("\n")).toContain("extra.unused");
  });

  it("fails when a catalog lacks a key", () => {
    const es = { nav: { title: "Inicio" } };
    const root = makeFixture(
      { en: baseCatalog, es, fr: baseCatalog },
      'export const x = t("nav.title");'
    );
    const result = checkI18n({ root, codeDirs: ["app"] });
    expect(result.errors.join("\n")).toContain("es catalog is missing keys");
  });

  it("fails when code uses an undefined key", () => {
    const root = makeFixture(
      { en: baseCatalog, es: baseCatalog, fr: baseCatalog },
      'export const x = t("nav.missing");'
    );
    const result = checkI18n({ root, codeDirs: ["app"] });
    expect(result.errors.join("\n")).toContain("nav.missing");
  });

  it("passes on the repository catalogs", () => {
    const root = path.resolve(__dirname, "..", "..");
    const result = checkI18n({ root });
    expect(result.errors).toEqual([]);
  });
});
