'use client';

import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { setRawStorageItem } from "@/lib/storage";
import { LOCALE_STORAGE_KEY, resolveLocale, setLocaleCookie } from "@/lib/locale";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const handleLanguageChange = (language: string) => {
    const locale = resolveLocale({ cookie: language });
    i18n.changeLanguage(locale);
    setRawStorageItem(LOCALE_STORAGE_KEY, locale);
    // Cookie lets the server render the right lang on the next load.
    setLocaleCookie(locale);
    document.documentElement.lang = locale;
  };

  return (
    <Select value={i18n.language} onValueChange={handleLanguageChange}>
      <SelectTrigger className="w-[100px]" aria-label="Select language">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="en">English</SelectItem>
        <SelectItem value="es">Español</SelectItem>
        <SelectItem value="fr">Français</SelectItem>
      </SelectContent>
    </Select>
  );
}
