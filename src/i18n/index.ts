import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enCommon from "../locales/en/common.json";
import esCommon from "../locales/es/common.json";
import frCommon from "../locales/fr/common.json";
import { getRawStorageItem } from "@/lib/storage";
import { LOCALE_STORAGE_KEY, parseLocaleCookie, resolveLocale } from "@/lib/locale";

const resources = {
  en: { common: enCommon },
  es: { common: esCommon },
  fr: { common: frCommon },
};

// Detect initial language (only on client-side)
const getInitialLanguage = (): string => {
  // Check if we're in browser
  if (typeof window === "undefined") {
    return "en";
  }

  // Cookie first (matches the server-rendered lang), then the legacy
  // stored preference, then navigator.language.
  return resolveLocale({
    cookie: parseLocaleCookie(document.cookie),
    stored: getRawStorageItem(LOCALE_STORAGE_KEY),
    navigatorLanguage: navigator.language,
  });
};

i18n.use(initReactI18next).init({
  resources,
  lng: getInitialLanguage(),
  defaultNS: "common",
  interpolation: {
    escapeValue: false, // React already handles escaping
  },
  fallbackLng: "en",
  ns: ["common"],
});

export default i18n;
