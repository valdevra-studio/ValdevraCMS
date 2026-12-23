import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreRateShieldManifest } from './manifest';

export const coreRateShieldSettingsSchema = z.object({
  windowSeconds: z.number().int().min(10).max(300),
  maxActionsPerWindow: z.number().int().min(5).max(200),
  maxPublishPerMinute: z.number().int().min(2).max(60),
  cooldownSeconds: z.number().int().min(5).max(120),
  enableBurstBuffer: z.boolean(),
  trackAnonymousEvents: z.boolean(),
  blockRepeatedIdenticalSaves: z.boolean(),
});

export type CoreRateShieldSettings = z.infer<typeof coreRateShieldSettingsSchema>;

export const coreRateShieldSettingsDefaults: CoreRateShieldSettings = {
  windowSeconds: 60,
  maxActionsPerWindow: 40,
  maxPublishPerMinute: 12,
  cooldownSeconds: 15,
  enableBurstBuffer: true,
  trackAnonymousEvents: false,
  blockRepeatedIdenticalSaves: true,
};

export const coreRateShieldSettingsConfig = {
  id: valdevraCoreRateShieldManifest.id,
  title: 'Core Rate Limiter & Flood Guard Settings',
  description:
    'Configure sliding-window quotas, burst buffers, publish velocity caps, and cooldown intervals.',
  schema: coreRateShieldSettingsSchema,
  defaults: coreRateShieldSettingsDefaults,
};
