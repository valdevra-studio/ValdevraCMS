import { defineValdevraPlugin, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreI18nProManifest } from './manifest';
import { coreI18nProSettingsConfig, type CoreI18nProSettings } from './settings';

export { valdevraCoreI18nProManifest, coreI18nProSettingsConfig };

export function resolveLocaleChain(
  requestedLocale: string,
  primaryFallback: string,
  secondaryFallback: string
): string[] {
  const clean = (val: string) => val.trim().toLowerCase();
  const candidates = [clean(requestedLocale), clean(primaryFallback), clean(secondaryFallback)].filter(
    Boolean
  );
  return Array.from(new Set(candidates));
}

export function isRtlLocale(locale: string, rtlLocalesCsv: string): boolean {
  const cleanLoc = locale.trim().toLowerCase().split('-')[0] ?? '';
  if (!cleanLoc) return false;
  const set = rtlLocalesCsv
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return set.includes(cleanLoc);
}

export function buildLocalizedSlug(slug: string, locale: string, prefixEnabled: boolean): string {
  const cleanSlug = slug.startsWith('/') ? slug : `/${slug}`;
  if (!prefixEnabled) return cleanSlug;
  const cleanLoc = locale.trim().toLowerCase();
  return cleanSlug.startsWith(`/${cleanLoc}/`) ? cleanSlug : `/${cleanLoc}${cleanSlug}`;
}

export function formatI18nDate(isoDate: string, pattern: CoreI18nProSettings['dateFormatPattern']): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  if (pattern === 'iso') return d.toISOString().slice(0, 10);
  if (pattern === 'short') {
    return d.toLocaleDateString('en-US', { year: '2-digit', month: 'numeric', day: 'numeric' });
  }
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

export const valdevraCoreI18nProPlugin = defineValdevraPlugin<CoreI18nProSettings>({
  manifest: valdevraCoreI18nProManifest,
  settings: coreI18nProSettingsConfig,
  services: (_api, ctx) => ({
    'core:i18n-matrix': {
      getFallbackChain: (locale: string) => {
        const s = ctx.getSettings();
        return resolveLocaleChain(locale, s.primaryFallbackLocale, s.secondaryFallbackLocale);
      },
      getDirection: (locale: string) => {
        const s = ctx.getSettings();
        if (!s.enableRtlAutoSwitch) return 'ltr';
        return isRtlLocale(locale, s.rtlLocalesCsv) ? 'rtl' : 'ltr';
      },
      formatLocalizedSlug: (slug: string, locale: string) => {
        const s = ctx.getSettings();
        return buildLocalizedSlug(slug, locale, s.localizeSlugsWithPrefix);
      },
      getDateFormatPattern: () => ctx.getSettings().dateFormatPattern,
      formatDate: (isoDate: string) => formatI18nDate(isoDate, ctx.getSettings().dateFormatPattern),
    },
  }),
  hooks: (api, ctx) => ({
    filters: [
      {
        hook: 'i18n:resolveLocale',
        priority: 5,
        handler: (value: unknown) => {
          const s = ctx.getSettings();
          const requested =
            typeof value === 'string' && value.trim() ? value : s.primaryFallbackLocale;
          return resolveLocaleChain(
            requested,
            s.primaryFallbackLocale,
            s.secondaryFallbackLocale
          )[0];
        },
      },
      {
        hook: 'content:beforeSave',
        priority: 15,
        handler: (value: unknown) => {
          if (!value || typeof value !== 'object') return value;
          const s = ctx.getSettings();
          const entry = value as ValdevraContentEntry;
          const entryLocale =
            typeof entry.fields?.locale === 'string' ? entry.fields.locale.trim() : '';
          let nextEntry = entry;
          if (s.localizeSlugsWithPrefix && entryLocale && entryLocale !== s.primaryFallbackLocale) {
            nextEntry = {
              ...entry,
              slug: buildLocalizedSlug(entry.slug, entryLocale, true),
            };
          }
          if (
            s.warnOnMissingTranslation &&
            nextEntry.status === 'published' &&
            (!nextEntry.i18n || !nextEntry.i18n[s.primaryFallbackLocale])
          ) {
            api.logger.info(
              `Entry "${nextEntry.title}" has no "${s.primaryFallbackLocale}" translation override; fallback chain "${resolveLocaleChain(s.primaryFallbackLocale, s.primaryFallbackLocale, s.secondaryFallbackLocale).join(' -> ')}" active.`
            );
          }
          return nextEntry;
        },
      },
      {
        hook: 'frontend:renderMeta',
        priority: 15,
        handler: (value: unknown, hookCtx?: Record<string, unknown>) => {
          if (!value || typeof value !== 'object') return value;
          const s = ctx.getSettings();
          const meta = value as {
            title: string;
            description: string;
            tags: { name: string; content: string }[];
          };
          const loc =
            typeof hookCtx?.locale === 'string' ? hookCtx.locale : s.primaryFallbackLocale;
          const dir =
            s.enableRtlAutoSwitch && isRtlLocale(loc, s.rtlLocalesCsv) ? 'rtl' : 'ltr';
          const filteredTags = (meta.tags ?? []).filter(
            (t) => t.name !== 'valdevra:locale' && t.name !== 'valdevra:dir'
          );
          return {
            ...meta,
            tags: [
              ...filteredTags,
              { name: 'valdevra:locale', content: loc },
              { name: 'valdevra:dir', content: dir },
            ],
          };
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-i18n-audit',
      label: 'Core i18n: Audit Missing Entry Translations',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const entries = await api.content.query('*');
        const missing = entries.filter(
          (entry) => !entry.i18n || !entry.i18n[s.primaryFallbackLocale]
        );
        api.ui.notify({
          title: 'Core i18n Translation Audit',
          description: s.warnOnMissingTranslation
            ? `${missing.length} of ${entries.length} entries lack "${s.primaryFallbackLocale}" override (fallback -> ${s.secondaryFallbackLocale}).`
            : `Scanned ${entries.length} entries cleanly (${s.dateFormatPattern} dates).`,
          variant: missing.length > 0 && s.warnOnMissingTranslation ? 'warning' : 'success',
        });
      },
    },
  ],
});

export default valdevraCoreI18nProPlugin;
