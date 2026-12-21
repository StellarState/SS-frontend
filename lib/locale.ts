/**
 * Locale selection shared by server and client (#875).
 *
 * The chosen locale is stored in a cookie so the root layout can set
 * `<html lang>` on the server for the very first paint (screen readers
 * get the right pronunciation, no flash of the wrong language, no
 * hydration mismatch). The legacy localStorage "language" key is kept
 * in sync for existing stored preferences.
 */

export const SUPPORTED_LOCALES = ["en", "es", "fr"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "ss-locale";
export const LOCALE_STORAGE_KEY = "language";

export function isSupportedLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

/** Normalises values like "fr-FR" / "ES" to a supported locale, if any. */
export function normalizeLocale(value: string | null | undefined): Locale | null {
  if (!value) return null;
  const base = value.toLowerCase().split("-")[0];
  return isSupportedLocale(base) ? base : null;
}

/**
 * Picks the locale in priority order: explicit cookie (server truth),
 * then the legacy stored preference, then the browser language.
 */
export function resolveLocale(input: {
  cookie?: string | null;
  stored?: string | null;
  navigatorLanguage?: string | null;
}): Locale {
  return (
    normalizeLocale(input.cookie) ??
    normalizeLocale(input.stored) ??
    normalizeLocale(input.navigatorLanguage) ??
    DEFAULT_LOCALE
  );
}

/** Reads the locale cookie out of a Cookie header / document.cookie string. */
export function parseLocaleCookie(cookieHeader: string | null | undefined): Locale | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === LOCALE_COOKIE) {
      return normalizeLocale(decodeURIComponent(rest.join("=")));
    }
  }
  return null;
}

/** Persists the locale cookie for one year, readable by the server layout. */
export function setLocaleCookie(locale: Locale): void {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

export const LOCALE_METADATA: Record<Locale, { title: string; description: string }> = {
  en: {
    title: "StellarSettle",
    description: "Modern web interface for decentralized invoice financing",
  },
  es: {
    title: "StellarSettle",
    description: "Interfaz web moderna para la financiación descentralizada de facturas",
  },
  fr: {
    title: "StellarSettle",
    description: "Interface web moderne pour le financement décentralisé de factures",
  },
};
