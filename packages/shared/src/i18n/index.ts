import type { LanguageCode } from '../constants';
import { enCatalog, type DeepPartialTranslation, type TranslationCatalog } from './en';
import { knCatalog, hiCatalog } from './kn_hi';
import { mrCatalog, guCatalog, bnCatalog } from './mr_gu_bn';

export const TRANSLATIONS: Record<LanguageCode, DeepPartialTranslation> = {
  en: enCatalog,
  kn: knCatalog,
  hi: hiCatalog,
  mr: mrCatalog,
  gu: guCatalog,
  bn: bnCatalog,
};

type SectionKey = keyof TranslationCatalog;

export function t<S extends SectionKey, K extends keyof TranslationCatalog[S]>(
  lang: LanguageCode,
  section: S,
  key: K
): string {
  const localized = TRANSLATIONS[lang]?.[section]?.[key];
  if (typeof localized === 'string' && localized.length > 0) {
    return localized;
  }
  return enCatalog[section][key] as unknown as string;
}
