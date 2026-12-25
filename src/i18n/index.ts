import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enCommon from "../locales/en/common.json";
import esCommon from "../locales/es/common.json";
import frCommon from "../locales/fr/common.json";

const resources = {
  en: { common: enCommon },
  es: { common: esCommon },
  fr: { common: frCommon },
};

/**
 * Always start in English so server and first client render match (#841).
 * The stored language is applied after mount in `Providers`.
 */
const getInitialLanguage = (): string => "en";

i18n.use(initReactI18next).init({
  resources,
  lng: getInitialLanguage(),
  supportedLngs: ["en", "es", "fr"],
  defaultNS: "common",
  interpolation: {
    escapeValue: false, // React already handles escaping
  },
  fallbackLng: "en",
  ns: ["common"],
});

export default i18n;

// Type the translation function keys from the English catalog (#843).
declare module "react-i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof enCommon;
    };
  }
}
