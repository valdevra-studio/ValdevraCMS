import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreI18nProManifest } from './manifest';

export const coreI18nProSettingsSchema = z.object({
  primaryFallbackLocale: z.enum(['en', 'fr', 'es', 'de']),
  secondaryFallbackLocale: z.enum(['en', 'fr', 'es', 'de']),
  enableRtlAutoSwitch: z.boolean(),
  rtlLocalesCsv: z.string().max(160),
  localizeSlugsWithPrefix: z.boolean(),
  warnOnMissingTranslation: z.boolean(),
  dateFormatPattern: z.enum(['iso', 'long', 'short']),
});

export type CoreI18nProSettings = z.infer<typeof coreI18nProSettingsSchema>;

export const coreI18nProSettingsDefaults: CoreI18nProSettings = {
  primaryFallbackLocale: 'en',
  secondaryFallbackLocale: 'fr',
  enableRtlAutoSwitch: true,
  rtlLocalesCsv: 'ar, he, fa, ur',
  localizeSlugsWithPrefix: true,
  warnOnMissingTranslation: true,
  dateFormatPattern: 'long',
};

export const coreI18nProSettingsConfig = {
  id: valdevraCoreI18nProManifest.id,
  title: 'Core i18n & Locale Matrix Settings',
  description:
    'Configure Core SDK locale fallback chains, RTL script triggers, localized slug prefix rules, and translation warnings.',
  schema: coreI18nProSettingsSchema,
  defaults: coreI18nProSettingsDefaults,
};
