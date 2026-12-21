import { describe, it, expect } from "vitest";
import { checkSource, MIN_FONT_PX } from "../check-design-tokens.mjs";

type Violation = { rule: string; line: number };
const rules = (src: string, file = "components/X.tsx") =>
  (checkSource(src, file) as Violation[]).map((v) => v.rule);

describe("scripts/check-design-tokens", () => {
  it("uses a 12px minimum", () => {
    expect(MIN_FONT_PX).toBe(12);
  });

  describe("no-hex-color", () => {
    it("flags hex colours in props, strings and Tailwind arbitrary values", () => {
      expect(rules(`<Area stroke="#2563eb" />`)).toEqual(["no-hex-color"]);
      expect(rules(`const c = '#fff';`)).toEqual(["no-hex-color"]);
      expect(rules(`<div className="bg-[#123456]" />`)).toEqual(["no-hex-color"]);
      expect(rules(`<div className="text-[#abc]" />`)).toEqual(["no-hex-color"]);
    });

    it("ignores tokens, issue references and comments", () => {
      expect(rules(`<Area stroke="var(--chart-1)" />`)).toEqual([]);
      expect(rules(`label: "Fixed in (#835)"`)).toEqual([]);
      expect(rules(`// was #2563eb before #855`)).toEqual([]);
      expect(rules(`&#123;`)).toEqual([]);
    });

    it("allows hex values only in CSS custom property definitions", () => {
      expect(rules(`  --chart-1: #2563eb;`, "app/globals.css")).toEqual([]);
      expect(rules(`  color: #2563eb;`, "app/globals.css")).toEqual(["no-hex-color"]);
    });
  });

  describe("min-font-size", () => {
    it("flags arbitrary sizes below 12px", () => {
      expect(rules(`<span className="text-[10px]" />`)).toEqual(["min-font-size"]);
      expect(rules(`<span className="text-[11px]" />`)).toEqual(["min-font-size"]);
      expect(rules(`<span className="text-[0.6rem]" />`)).toEqual(["min-font-size"]);
      expect(rules(`<span className="text-[0.65em]" />`)).toEqual(["min-font-size"]);
    });

    it("flags small chart and inline font sizes", () => {
      expect(rules(`<XAxis tick={{ fontSize: 11 }} />`)).toEqual(["min-font-size"]);
      expect(rules(`style={{ fontSize: "10px" }}`)).toEqual(["min-font-size"]);
      expect(rules(`.x { font-size: 9px; }`, "app/print.css")).toEqual(["min-font-size"]);
    });

    it("accepts 12px and the standard scale", () => {
      expect(rules(`<span className="text-[12px] text-xs" />`)).toEqual([]);
      expect(rules(`<XAxis tick={{ fontSize: 12 }} />`)).toEqual([]);
      expect(rules(`<span className="text-[0.75rem]" />`)).toEqual([]);
    });
  });
});
