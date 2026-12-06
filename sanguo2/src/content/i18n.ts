import zhHans from '../../content/i18n/zh-Hans.json';
import en from '../../content/i18n/en.json';

export type Locale = 'zh-Hans' | 'en';

const dicts: Record<Locale, Record<string, string>> = {
  'zh-Hans': zhHans,
  en,
};

let currentLocale: Locale = 'zh-Hans';

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function t(key: string): string {
  return dicts[currentLocale][key] ?? dicts.en[key] ?? key;
}

export function localName(name: { zh: string; ja?: string | undefined; en: string }): string {
  return currentLocale === 'en' ? name.en : name.zh;
}
