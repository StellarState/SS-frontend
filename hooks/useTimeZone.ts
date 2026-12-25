"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_TIME_ZONE,
  LOCALE_PREFERENCES_CHANGED,
  getTimeZone,
  markLocalePreferencesReady,
  setLocalePreferences,
} from "@/src/i18n/formatting";

/**
 * Active time zone preference. The first render uses "UTC" so SSR and
 * hydration output match; the stored/browser time zone applies after mount.
 */
export function useTimeZone(): {
  timeZone: string;
  setTimeZone: (timeZone: string) => void;
} {
  const [timeZone, setTimeZoneState] = useState<string>(DEFAULT_TIME_ZONE);

  useEffect(() => {
    markLocalePreferencesReady();
    setTimeZoneState(getTimeZone());
    const handleChange = () => setTimeZoneState(getTimeZone());
    window.addEventListener(LOCALE_PREFERENCES_CHANGED, handleChange);
    return () => {
      window.removeEventListener(LOCALE_PREFERENCES_CHANGED, handleChange);
    };
  }, []);

  const setTimeZone = useCallback((next: string) => {
    if (!next) return;
    setLocalePreferences({ timeZone: next });
    setTimeZoneState(next);
  }, []);

  return { timeZone, setTimeZone };
}

export default useTimeZone;
