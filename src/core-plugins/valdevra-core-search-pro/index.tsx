import { defineValdevraPlugin, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreSearchProManifest } from './manifest';
import { coreSearchProSettingsConfig, type CoreSearchProSettings } from './settings';

export { valdevraCoreSearchProManifest, coreSearchProSettingsConfig };

export interface SearchWeights {
  titleWeight: number;
  excerptWeight: number;
  bodyWeight: number;
  fuzzy: boolean;
}

export function tokenizeSearchQuery(query: string, minLen = 2): string[] {
  const floor = Math.max(1, minLen);
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= floor)
    )
  );
}

function countOccurrences(haystack: string, needle: string, fuzzy: boolean): number {
  if (!haystack || !needle) return 0;
  const lower = haystack.toLowerCase();
  if (lower.includes(needle)) return 1;
  if (fuzzy && needle.length > 4) {
    const stem = needle.slice(0, needle.length - 1);
    return lower.includes(stem) ? 0.6 : 0;
  }
  return 0;
}

export function scoreSearchEntry(
  entry: Pick<ValdevraContentEntry, 'title' | 'fields' | 'blocks'>,
  tokens: readonly string[],
  weights: SearchWeights
): number {
  if (tokens.length === 0) return 0;
  const excerpt = String(entry.fields?.excerpt ?? '');
  const body = (entry.blocks ?? [])
    .map((b) => JSON.stringify(b.data ?? {}))
    .join(' ');
  let total = 0;
  for (const tok of tokens) {
    total += countOccurrences(entry.title, tok, weights.fuzzy) * weights.titleWeight;
    total += countOccurrences(excerpt, tok, weights.fuzzy) * weights.excerptWeight;
    total += countOccurrences(body, tok, weights.fuzzy) * weights.bodyWeight;
  }
  return Math.round(total * 100) / 100;
}

export const valdevraCoreSearchProPlugin = defineValdevraPlugin<CoreSearchProSettings>({
  manifest: valdevraCoreSearchProManifest,
  settings: coreSearchProSettingsConfig,
  services: (api, ctx) => ({
    'core:search-index': {
      search: async (query: string) => {
        const s = ctx.getSettings();
        const tokens = tokenizeSearchQuery(query, s.minQueryLength);
        if (tokens.length === 0) return [];
        const cacheKey = `q:${tokens.join('+')}:${s.includeDraftsInAdminSearch ? 'all' : 'pub'}`;
        return api.cache.getOrSet(
          cacheKey,
          async () => {
            const entries = await api.content.query('*', {
              status: s.includeDraftsInAdminSearch ? 'all' : 'published',
            });
            return entries
              .map((entry) => ({
                entry,
                score: scoreSearchEntry(entry, tokens, {
                  titleWeight: s.titleWeight,
                  excerptWeight: s.excerptWeight,
                  bodyWeight: s.bodyWeight,
                  fuzzy: s.enableFuzzyStemming,
                }),
              }))
              .filter((r) => r.score > 0)
              .sort((a, b) => b.score - a.score)
              .slice(0, s.maxResultsPerQuery);
          },
          60_000
        );
      },
      getRankingConfig: () => {
        const s = ctx.getSettings();
        return {
          titleWeight: s.titleWeight,
          excerptWeight: s.excerptWeight,
          bodyWeight: s.bodyWeight,
          minQueryLength: s.minQueryLength,
          includeDraftsInAdminSearch: s.includeDraftsInAdminSearch,
          maxResultsPerQuery: s.maxResultsPerQuery,
          enableFuzzyStemming: s.enableFuzzyStemming,
        };
      },
      clearIndexCache: () => api.cache.clear(),
    },
  }),
  hooks: (api) => ({
    actions: [
      {
        hook: 'content:afterSave',
        priority: 10,
        handler: () => {
          api.cache.clear();
        },
      },
      {
        hook: 'content:afterDelete',
        priority: 10,
        handler: () => {
          api.cache.clear();
        },
      },
      {
        hook: 'settings:updated',
        priority: 10,
        handler: (payload: unknown) => {
          const info = payload as { schemaId?: string } | undefined;
          if (!info || info.schemaId === valdevraCoreSearchProManifest.id) {
            api.cache.clear();
          }
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-search-rebuild',
      label: 'Core Search: Rebuild Local Index & Flush Cache',
      group: 'Core SDK',
      action: async () => {
        api.cache.clear();
        const s = ctx.getSettings();
        const entries = await api.content.query('*', {
          status: s.includeDraftsInAdminSearch ? 'all' : 'published',
        });
        api.ui.notify({
          title: 'Core Search Index Refreshed',
          description: `Indexed ${entries.length} entries (weights ${s.titleWeight}/${s.excerptWeight}/${s.bodyWeight}).`,
          variant: 'success',
        });
      },
    },
  ],
});

export default valdevraCoreSearchProPlugin;
