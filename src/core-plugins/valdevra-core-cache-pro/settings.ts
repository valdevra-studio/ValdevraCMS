import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreCacheProManifest } from './manifest';

export const coreCacheProSettingsSchema = z.object({
  defaultTtlSeconds: z.number().int().min(15).max(3600),
  maxEntriesPerNamespace: z.number().int().min(25).max(250),
  staleWhileRevalidate: z.boolean(),
  purgeOnContentPublish: z.boolean(),
  purgeOnThemeSwitch: z.boolean(),
  warmPublishedEntriesOnBoot: z.boolean(),
  cacheKeyPrefix: z.string().min(1).max(24),
});

export type CoreCacheProSettings = z.infer<typeof coreCacheProSettingsSchema>;

export const coreCacheProSettingsDefaults: CoreCacheProSettings = {
  defaultTtlSeconds: 300,
  maxEntriesPerNamespace: 150,
  staleWhileRevalidate: true,
  purgeOnContentPublish: true,
  purgeOnThemeSwitch: true,
  warmPublishedEntriesOnBoot: true,
  cacheKeyPrefix: 'vcache',
};

export const coreCacheProSettingsConfig = {
  id: valdevraCoreCacheProManifest.id,
  title: 'Core Smart Cache & Preloader Settings',
  description:
    'Configure default TTL, namespace key prefixes, automatic purge triggers, and boot prewarming.',
  schema: coreCacheProSettingsSchema,
  defaults: coreCacheProSettingsDefaults,
};
