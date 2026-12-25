/**
 * Locale and time zone preferences (#841).
 *
 * Preferences are stored client-side. Server rendering and the first client
 * render always use the deterministic defaults ("en" / "UTC") so hydration
 * never sees different output; components switch to stored preferences after
 * mount through `useLocale` / `useTimeZone` or the helpers below.
 */

import i18n from "./index";
import {
  DEFAULT_LOCALE,
  DEFAULT_TIME_ZONE,
  formatCurrency as formatCurrencyBase,
  formatDate as formatDateBase,
  formatDateShort as formatDateShortBase,
  formatDateTime as formatDateTimeBase,
  formatDateWithTimeZone as formatDateWithTimeZoneBase,
  formatNumber as formatNumberBase,
  formatPercent as formatPercentBase,
  formatXLM as formatXLMBase,
  formatUsdc as formatUsdcBase,
  type FormatLocale,
} from "@/lib/format";
import { STORAGE_KEYS, getStorageItem, setStorageItem, setRawStorageItem } from "@/lib/storage";
import { z } from "zod";

export const SUPPORTED_LOCALES = ["en", "es", "fr"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_PREFERENCES_CHANGED = "ss:locale-preferences-changed";

const localePreferencesSchema = z.object({
  locale: z.string().optional(),
  timeZone: z.string().optional(),
});

export type LocalePreferences = z.infer<typeof localePreferencesSchema>;

// Keeps server and first client render on the deterministic defaults (#841).
let clientPreferencesReady = false;

/** Marks preferences as safe to read (called after client mount). */
export function markLocalePreferencesReady(): void {
  clientPreferencesReady = true;
}

export function isSupportedLocale(value: string | null | undefined): value is SupportedLocale {
  return value === "en" || value === "es" || value === "fr";
}

/** Returns the active display locale. Safe on the server. */
export function getLocale(): string {
  if (typeof window === "undefined" || !clientPreferencesReady) {
    return DEFAULT_LOCALE;
  }
  const language = i18n.language || "en";
  return isSupportedLocale(language) ? language : "en";
}

/** Returns the preferred IANA time zone. Safe on the server. */
export function getTimeZone(): string {
  if (typeof window === "undefined" || !clientPreferencesReady) {
    return DEFAULT_TIME_ZONE;
  }
  const prefs = getStorageItem(
    STORAGE_KEYS.localePreferences,
    localePreferencesSchema,
    {}
  );
  if (prefs.timeZone) return prefs.timeZone;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** Persists locale and/or time zone preferences and applies them to i18n. */
export function setLocalePreferences(prefs: LocalePreferences): void {
  const current = getStorageItem(
    STORAGE_KEYS.localePreferences,
    localePreferencesSchema,
    {}
  );
  const next: LocalePreferences = {
    ...current,
    ...(prefs.locale !== undefined ? { locale: prefs.locale } : {}),
    ...(prefs.timeZone !== undefined ? { timeZone: prefs.timeZone } : {}),
  };
  setStorageItem(STORAGE_KEYS.localePreferences, next);

  if (typeof window !== "undefined") {
    if (prefs.locale) {
      if (isSupportedLocale(prefs.locale)) {
        setRawStorageItem("language", prefs.locale);
      }
      i18n.changeLanguage(prefs.locale).catch(() => {
        // Keep the stored preference; next initialisation retries.
      });
    }
    window.dispatchEvent(
      new CustomEvent(LOCALE_PREFERENCES_CHANGED, { detail: next })
    );
  }
}

/* Preference-aware wrappers. The formatting logic lives in lib/format.ts. */

export function formatCurrency(amount: number, currency: string = "USD"): string {
  return formatCurrencyBase(amount, currency, getLocale());
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return formatNumberBase(value, options, getLocale());
}

export function formatPercent(value: number | null | undefined): string {
  return formatPercentBase(value, getLocale());
}

export function formatXLM(amount: number | string | bigint): string {
  return formatXLMBase(amount, getLocale());
}

export function formatUsdc(amount: number | string | null | undefined): string {
  return formatUsdcBase(amount, getLocale());
}

export function formatDate(
  date: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  return formatDateBase(date, options, getLocale(), getTimeZone());
}

/** Formats a date, returning `fallback` for missing or invalid input. */
export function formatDateOr(
  date: Date | string | number | null | undefined,
  fallback: string = "—",
  options?: Intl.DateTimeFormatOptions
): string {
  if (date === null || date === undefined || date === "") return fallback;
  return formatDate(date, options) || fallback;
}

export function formatDateShort(date: Date | string | number | null | undefined): string {
  return formatDateShortBase(date, getLocale(), getTimeZone());
}

export function formatDateTime(date: Date | string | number | null | undefined): string {
  return formatDateTimeBase(date, getLocale(), getTimeZone());
}

export function formatDateWithTimeZone(
  date: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  return formatDateWithTimeZoneBase(date, getTimeZone(), getLocale(), options);
}

export { DEFAULT_LOCALE, DEFAULT_TIME_ZONE };
export type { FormatLocale };
