import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contrastRatio } from "../palette";
import {
  GRAPHIC_TOKENS,
  TEXT_TOKENS,
  TOKEN_VALUES,
  chartColors,
  themeColors,
  type ThemeName,
} from "../themeTokens";

const THEMES: ThemeName[] = ["light", "dark"];
const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return css.slice(start, css.indexOf("}", start));
}

describe("lib/themeTokens", () => {
  it("exposes chart colours as CSS variables, never literals", () => {
    for (const value of [...Object.values(chartColors), ...Object.values(themeColors)]) {
      expect(value).toMatch(/^var\(--[\w-]+\)$/);
    }
  });

  it.each(THEMES)("text tokens meet 4.5:1 on the %s background and card", (theme) => {
    const t = TOKEN_VALUES[theme];
    for (const token of TEXT_TOKENS) {
      expect(contrastRatio(t[token], t.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t[token], t.card)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(THEMES)("chart tokens meet 3:1 on the %s background", (theme) => {
    const t = TOKEN_VALUES[theme];
    for (const token of GRAPHIC_TOKENS) {
      expect(contrastRatio(t[token], t.background)).toBeGreaterThanOrEqual(3);
    }
  });

  it("reference values match the definitions in app/globals.css", () => {
    const sources: Record<ThemeName, string> = { light: block(":root"), dark: block(".dark") };
    for (const theme of THEMES) {
      for (const token of [...GRAPHIC_TOKENS, "success", "warning"]) {
        const match = sources[theme].match(new RegExp(`--${token}:\\s*(#[0-9a-fA-F]{6})`));
        expect(match?.[1]?.toLowerCase(), `${theme} --${token}`).toBe(TOKEN_VALUES[theme][token]);
      }
    }
  });

  it("registers Tailwind colour utilities for every new token", () => {
    for (const token of [...GRAPHIC_TOKENS, "success", "warning"]) {
      expect(css).toContain(`--color-${token}: var(--${token});`);
    }
  });
});
