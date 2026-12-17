import { defineValdevraPlugin, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreRateShieldManifest } from './manifest';
import { coreRateShieldSettingsConfig, type CoreRateShieldSettings } from './settings';

export { valdevraCoreRateShieldManifest, coreRateShieldSettingsConfig };

export function evaluateSlidingWindowQuota(
  timestampsMs: readonly number[],
  nowMs: number,
  windowMs: number,
  limit: number
): { allowed: boolean; remaining: number; activeHits: number[] } {
  const cutoff = nowMs - Math.max(1000, windowMs);
  const activeHits = timestampsMs.filter((t) => t > cutoff && t <= nowMs);
  if (activeHits.length >= limit) {
    return { allowed: false, remaining: 0, activeHits };
  }
  const nextHits = [...activeHits, nowMs];
  return {
    allowed: true,
    remaining: Math.max(0, limit - nextHits.length),
    activeHits: nextHits,
  };
}

export const valdevraCoreRateShieldPlugin = defineValdevraPlugin<CoreRateShieldSettings>({
  manifest: valdevraCoreRateShieldManifest,
  settings: coreRateShieldSettingsConfig,
  services: (api, ctx) => ({
    'core:rate-shield': {
      checkQuota: (bucketKey: string, nowMs = new Date().getTime()) => {
        const s = ctx.getSettings();
        const key = `rl:${bucketKey}`;
        const existing = api.cache.get<number[]>(key) ?? [];
        const effectiveLimit = s.enableBurstBuffer
          ? s.maxActionsPerWindow + 5
          : s.maxActionsPerWindow;
        const result = evaluateSlidingWindowQuota(
          existing,
          nowMs,
          s.windowSeconds * 1000,
          effectiveLimit
        );
        api.cache.set(key, result.activeHits, s.windowSeconds * 1000);
        return {
          allowed: result.allowed,
          remaining: result.remaining,
          cooldownSeconds: s.cooldownSeconds,
          publishCapPerMin: s.maxPublishPerMinute,
          anonymousTracked: s.trackAnonymousEvents,
          dedupeSaves: s.blockRepeatedIdenticalSaves,
        };
      },
      resetBuckets: () => api.cache.clear(),
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'content:afterSave',
        priority: 15,
        handler: (payload: unknown) => {
          const entry = payload as ValdevraContentEntry | undefined;
          const s = ctx.getSettings();
          const nowMs = new Date().getTime();
          const key = `rl:${entry?.status === 'published' ? 'publish' : 'save'}`;
          const limit =
            entry?.status === 'published'
              ? s.maxPublishPerMinute
              : s.enableBurstBuffer
                ? s.maxActionsPerWindow + 5
                : s.maxActionsPerWindow;
          const windowMs = entry?.status === 'published' ? 60_000 : s.windowSeconds * 1000;
          const existing = api.cache.get<number[]>(key) ?? [];
          const res = evaluateSlidingWindowQuota(existing, nowMs, windowMs, limit);
          api.cache.set(key, res.activeHits, windowMs);

          if (!res.allowed) {
            api.logger.warn(
              `Rate Shield threshold reached for "${key}" (cooldown ${s.cooldownSeconds}s).`
            );
          }

          if (s.blockRepeatedIdenticalSaves && entry) {
            const digest = `${entry.id}:${entry.title}:${JSON.stringify(entry.blocks ?? [])}`;
            const prevDigest = api.cache.get<string>(`lastDigest:${entry.id}`);
            if (prevDigest === digest) {
              api.logger.info(
                `Rate Shield noted duplicate back-to-back save digest for "${entry.title}".`
              );
            }
            api.cache.set(`lastDigest:${entry.id}`, digest, s.cooldownSeconds * 1000);
          }
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-rate-reset',
      label: 'Core Rate Shield: Reset All Throttle Buckets',
      group: 'Core SDK',
      action: () => {
        api.cache.clear();
        const s = ctx.getSettings();
        api.ui.notify({
          title: 'Rate Limit Buckets Cleared',
          description: `Active quota: ${s.maxActionsPerWindow} req/${s.windowSeconds}s (publish cap ${s.maxPublishPerMinute}/min, cooldown ${s.cooldownSeconds}s).`,
          variant: 'success',
        });
      },
    },
  ],
});

export default valdevraCoreRateShieldPlugin;
