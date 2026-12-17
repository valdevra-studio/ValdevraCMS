import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreCacheProManifest } from './manifest';
import { coreCacheProSettingsConfig, type CoreCacheProSettings } from './settings';

export { valdevraCoreCacheProManifest, coreCacheProSettingsConfig };

export function buildNamespacedCacheKey(prefix: string, namespace: string, id: string): string {
  const cleanPrefix = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'vcache';
  return `${cleanPrefix}:${namespace.trim()}:${id.trim()}`;
}

export function computeCacheHitRate(hits: number, misses: number): number {
  const total = Math.max(0, hits) + Math.max(0, misses);
  if (total === 0) return 100;
  return Math.round((Math.max(0, hits) / total) * 100);
}

export const valdevraCoreCacheProPlugin = defineValdevraPlugin<CoreCacheProSettings>({
  manifest: valdevraCoreCacheProManifest,
  settings: coreCacheProSettingsConfig,
  onActivate: async (api, ctx) => {
    const s = ctx.getSettings();
    if (!s.warmPublishedEntriesOnBoot) return;
    const published = await api.content.query('*', {
      status: 'published',
      limit: Math.min(25, s.maxEntriesPerNamespace),
    });
    const ttlMs = s.defaultTtlSeconds * 1000;
    for (const entry of published) {
      api.cache.set(buildNamespacedCacheKey(s.cacheKeyPrefix, 'entry', entry.id), entry.title, ttlMs);
    }
  },
  services: (api, ctx) => ({
    'core:cache-pro': {
      stats: () => {
        const st = api.cache.stats();
        const s = ctx.getSettings();
        return {
          ...st,
          hitRatePercent: computeCacheHitRate(st.hits, st.misses),
          staleWhileRevalidate: s.staleWhileRevalidate,
          maxNamespaceCap: s.maxEntriesPerNamespace,
        };
      },
      getPolicy: () => ({ ...ctx.getSettings() }),
      flush: () => api.cache.clear(),
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'content:afterSave',
        priority: 10,
        handler: () => {
          if (ctx.getSettings().purgeOnContentPublish) {
            api.cache.clear();
          }
        },
      },
      {
        hook: 'content:afterDelete',
        priority: 10,
        handler: () => {
          if (ctx.getSettings().purgeOnContentPublish) {
            api.cache.clear();
          }
        },
      },
      {
        hook: 'theme:switched',
        priority: 10,
        handler: () => {
          if (ctx.getSettings().purgeOnThemeSwitch) {
            api.cache.clear();
          }
        },
      },
      {
        hook: 'settings:updated',
        priority: 15,
        handler: (payload: unknown) => {
          const info = payload as { schemaId?: string } | undefined;
          if (info?.schemaId === valdevraCoreCacheProManifest.id) {
            api.cache.clear();
          }
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-cache-flush',
      label: 'Core Cache: Flush & Rewarm Entry Cache',
      group: 'Core SDK',
      action: async () => {
        api.cache.clear();
        const s = ctx.getSettings();
        const entries = await api.content.query('*', { status: 'published', limit: 20 });
        for (const entry of entries) {
          api.cache.set(
            buildNamespacedCacheKey(s.cacheKeyPrefix, 'entry', entry.id),
            entry.title,
            s.defaultTtlSeconds * 1000
          );
        }
        api.ui.notify({
          title: 'Core Smart Cache Rewarmed',
          description: `Prewarmed ${entries.length} entries (${s.defaultTtlSeconds}s TTL, prefix "${s.cacheKeyPrefix}").`,
          variant: 'success',
        });
      },
    },
  ],
});

export default valdevraCoreCacheProPlugin;
