import { describe, it, expect, beforeEach } from "vitest";
import {
  isSupportedLocale,
  normalizeLocale,
  resolveLocale,
  parseLocaleCookie,
  setLocaleCookie,
  LOCALE_COOKIE,
  LOCALE_METADATA,
  SUPPORTED_LOCALES,
} from "../locale";

describe("lib/locale (#875)", () => {
  beforeEach(() => {
    document.cookie = `${LOCALE_COOKIE}=; path=/; max-age=0`;
  });

  it.each(SUPPORTED_LOCALES)("supports locale %s with translated metadata", (locale) => {
    expect(isSupportedLocale(locale)).toBe(true);
    expect(resolveLocale({ cookie: locale })).toBe(locale);
    expect(LOCALE_METADATA[locale].title).toBeTruthy();
    expect(LOCALE_METADATA[locale].description).toBeTruthy();
  });

  it("normalises regional tags and rejects unsupported locales", () => {
    expect(normalizeLocale("fr-FR")).toBe("fr");
    expect(normalizeLocale("ES")).toBe("es");
    expect(normalizeLocale("de-DE")).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
    expect(isSupportedLocale("de")).toBe(false);
  });

  it("prefers cookie over stored preference over browser language", () => {
    expect(resolveLocale({ cookie: "fr", stored: "es", navigatorLanguage: "en" })).toBe("fr");
    expect(resolveLocale({ stored: "es", navigatorLanguage: "fr" })).toBe("es");
    expect(resolveLocale({ navigatorLanguage: "fr-CA" })).toBe("fr");
    expect(resolveLocale({})).toBe("en");
    expect(resolveLocale({ cookie: "de", stored: "xx" })).toBe("en");
  });

  it("parses the locale cookie from a cookie header", () => {
    expect(parseLocaleCookie("theme=dark; ss-locale=es; other=1")).toBe("es");
    expect(parseLocaleCookie("theme=dark")).toBeNull();
    expect(parseLocaleCookie("ss-locale=de")).toBeNull();
    expect(parseLocaleCookie(null)).toBeNull();
  });

  it("writes a cookie the server layout can read back", () => {
    setLocaleCookie("fr");
    expect(parseLocaleCookie(document.cookie)).toBe("fr");
    setLocaleCookie("en");
    expect(parseLocaleCookie(document.cookie)).toBe("en");
  });
});
