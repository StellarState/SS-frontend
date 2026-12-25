import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import i18n from "@/src/i18n";
import { useLocale } from "../useLocale";
import { useTimeZone } from "../useTimeZone";

describe("useLocale / useTimeZone (#841)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "en";
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("reads the stored locale after mount", async () => {
    localStorage.setItem("language", "fr");
    await i18n.changeLanguage("fr");
    const { result } = renderHook(() => useLocale());
    await waitFor(() => expect(result.current.locale).toBe("fr"));
  });

  it("falls back to English when no locale is stored", () => {
    const { result } = renderHook(() => useLocale());
    expect(result.current.locale).toBe("en");
  });

  it("changes the locale and updates i18n", async () => {
    const { result } = renderHook(() => useLocale());
    act(() => result.current.setLocale("es"));
    expect(result.current.locale).toBe("es");
    expect(i18n.language).toBe("es");
    act(() => result.current.setLocale("de" as string));
    expect(result.current.locale).toBe("es");
  });

  it("reads a stored time zone and applies a change", async () => {
    localStorage.setItem(
      "ss:1:locale-preferences",
      JSON.stringify({ timeZone: "Europe/Berlin" })
    );
    const { result } = renderHook(() => useTimeZone());
    await waitFor(() => expect(result.current.timeZone).toBe("Europe/Berlin"));
    act(() => result.current.setTimeZone("Europe/Paris"));
    expect(result.current.timeZone).toBe("Europe/Paris");
    expect(localStorage.getItem("ss:1:locale-preferences")).toContain("Europe/Paris");
  });
});
