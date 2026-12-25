import {
  defineValdevraPlugin,
  getLocalizedContent,
  navigateValdevra,
  type ValdevraContentEntry,
} from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraSeoProManifest } from './manifest';
import { seoProSettingsConfig, type SeoProSettings } from './settings';
import { analyzeSeo, type SeoAnalysisResult, type SeoService } from './services';
import { createSeoAdminRoute, createSeoEditorSidebar } from './components/SeoComponents';

export type { SeoAnalysisResult, SeoService };
export { valdevraSeoProManifest, seoProSettingsConfig };

export const valdevraSeoProPlugin = defineValdevraPlugin<SeoProSettings>({
  manifest: valdevraSeoProManifest,
  settings: seoProSettingsConfig,
  services: () => ({
    'seo:analyze': { analyzeEntry: analyzeSeo } satisfies SeoService,
  }),
  slots: (api) => [
    {
      slotName: 'editor.sidebar',
      priority: 5,
      Component: createSeoEditorSidebar(api),
    },
  ],
  adminRoutes: (api) => [
    {
      id: 'seo-suite',
      path: '/admin/seo',
      title: 'SEO Suite',
      priority: 10,
      Component: createSeoAdminRoute(api),
    },
  ],
  adminMenus: [
    {
      id: 'seo-pro',
      label: 'SEO Suite',
      path: '/admin/seo',
      group: 'Extensions',
      icon: 'SearchCheck',
      order: 30,
    },
  ],
  commands: () => [
    {
      id: 'open-seo-suite',
      label: 'Open SEO Suite Audit',
      group: 'Extensions',
      action: () =>
        navigateValdevra(resolveScopedPluginPath('valdevra-seo-pro', 'seo-suite', '/admin/seo')),
    },
  ],
  hooks: (_api, ctx) => ({
    filters: [
      {
        hook: 'frontend:renderMeta',
        priority: 10,
        handler: (rawMeta, context) => {
          const meta = rawMeta as {
            title: string;
            description: string;
            tags: { name: string; content: string }[];
          };
          const settings = ctx.getSettings();
          const entry = context?.entry as ValdevraContentEntry | undefined;
          const locale =
            typeof (context as { locale?: unknown } | undefined)?.locale === 'string'
              ? String((context as { locale?: string }).locale)
              : 'en';
          const localizedFields = entry ? getLocalizedContent(entry, locale).fields : undefined;
          const customTitle =
            localizedFields &&
            typeof localizedFields.seoTitle === 'string' &&
            localizedFields.seoTitle.trim()
              ? localizedFields.seoTitle.trim()
              : meta.title;
          const customDesc =
            localizedFields &&
            typeof localizedFields.seoDescription === 'string' &&
            localizedFields.seoDescription.trim()
              ? localizedFields.seoDescription.trim()
              : meta.description;

          const suffix = settings.titleSuffix;
          const finalTitle =
            suffix && !customTitle.endsWith(suffix) ? `${customTitle}${suffix}` : customTitle;

          const nextTags: { name: string; content: string }[] = [
            ...meta.tags,
            { name: 'robots', content: settings.defaultRobots },
          ];
          if (settings.enableOpenGraph) {
            nextTags.push(
              { name: 'og:title', content: customTitle },
              { name: 'og:description', content: customDesc }
            );
          }

          return {
            title: finalTitle,
            description: customDesc,
            tags: nextTags,
          };
        },
      },
    ],
  }),
});

export default valdevraSeoProPlugin;
