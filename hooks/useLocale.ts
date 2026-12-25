"use client";

import { useCallback, useEffect, useState } from "react";
import i18n from "@/src/i18n";
import {
  getLocale,
  isSupportedLocale,
  markLocalePreferencesReady,
  setLocalePreferences,
} from "@/src/i18n/formatting";

/**
 * Active locale preference. The first render uses the server-safe default so
 * SSR and hydration output match; the stored preference applies after mount.
 */
export function useLocale(): {
  locale: string;
  setLocale: (locale: string) => void;
} {
  // Matches the language i18n starts with on the server ("en").
  const [locale, setLocaleState] = useState<string>("en");

  useEffect(() => {
    markLocalePreferencesReady();
    setLocaleState(getLocale());
    const handleLanguageChanged = (language: string) => {
      setLocaleState(isSupportedLocale(language) ? language : "en");
    };
    i18n.on("languageChanged", handleLanguageChanged);
    return () => {
      i18n.off("languageChanged", handleLanguageChanged);
    };
  }, []);

  const setLocale = useCallback((next: string) => {
    if (!isSupportedLocale(next)) return;
    setLocalePreferences({ locale: next });
    setLocaleState(next);
  }, []);

  return { locale, setLocale };
}

export default useLocale;
