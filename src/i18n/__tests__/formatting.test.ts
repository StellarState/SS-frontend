import { describe, it, expect, beforeEach, afterEach } from "vitest";
import i18n from "@/src/i18n";
import {
  getLocale,
  getTimeZone,
  setLocalePreferences,
  markLocalePreferencesReady,
  formatDate,
  formatDateOr,
  formatDateWithTimeZone,
  formatXLM,
  isSupportedLocale,
} from "../formatting";

describe("locale and time zone preferences (#841)", () => {
  beforeEach(() => {
    localStorage.clear();
    markLocalePreferencesReady();
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
    localStorage.clear();
  });

  it("recognises only supported locales", () => {
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("es")).toBe(true);
    expect(isSupportedLocale("fr")).toBe(true);
    expect(isSupportedLocale("de")).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
  });

  it("persists locale and applies it to i18n", async () => {
    setLocalePreferences({ locale: "es" });
    expect(getLocale()).toBe("es");
    expect(i18n.language).toBe("es");
    expect(localStorage.getItem("language")).toBe("es");
  });

  it("persists time zone and exposes it", () => {
    setLocalePreferences({ timeZone: "America/New_York" });
    expect(getTimeZone()).toBe("America/New_York");
  });

  it("formats using the stored locale and time zone", () => {
    setLocalePreferences({ locale: "fr", timeZone: "Asia/Tokyo" });
    expect(getLocale()).toBe("fr");
    const d = new Date("2023-12-25T23:30:00Z");
    expect(formatDate(d, { year: "numeric", month: "2-digit", day: "2-digit" })).toBe(
      "26/12/2023"
    );
    expect(formatDateOr(null)).toBe("—");
    expect(formatDateOr("not-a-date", "N/A")).toBe("N/A");
    expect(formatDateWithTimeZone(d)).toContain("UTC");
  });

  it("uses the stored locale for XLM amounts", () => {
    setLocalePreferences({ locale: "de" });
    // Unsupported locales keep the English fallback.
    expect(formatXLM(1000)).toBe("1,000.00 XLM");
    setLocalePreferences({ locale: "es" });
    expect(formatXLM(1000)).toBe("1000,00 XLM");
  });
});
