import { EN_STRINGS, type TranslationKey } from './en';

export type SupportedLocale = 'en';

const RTL_LOCALES = new Set(['ar', 'he', 'fa', 'ur']);

export function getTextDirection(locale: string = 'en'): 'ltr' | 'rtl' {
  const base = locale.split('-')[0].toLowerCase();
  return RTL_LOCALES.has(base) ? 'rtl' : 'ltr';
}

export function t(key: TranslationKey, vars?: Record<string, string | number>): string {
  let out: string = EN_STRINGS[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}
