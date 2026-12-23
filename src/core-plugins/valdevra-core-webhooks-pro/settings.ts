import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreWebhooksProManifest } from './manifest';

export const coreWebhooksProSettingsSchema = z.object({
  signPayloadsWithHmac: z.boolean(),
  replayToleranceSeconds: z.number().int().min(60).max(900),
  dispatchOnContentPublish: z.boolean(),
  dispatchOnThemeSwitch: z.boolean(),
  dispatchOnPluginToggle: z.boolean(),
  maxQueueRetention: z.number().int().min(10).max(100),
  dryRunLocalOnly: z.boolean(),
});

export type CoreWebhooksProSettings = z.infer<typeof coreWebhooksProSettingsSchema>;

export const coreWebhooksProSettingsDefaults: CoreWebhooksProSettings = {
  signPayloadsWithHmac: true,
  replayToleranceSeconds: 300,
  dispatchOnContentPublish: true,
  dispatchOnThemeSwitch: false,
  dispatchOnPluginToggle: true,
  maxQueueRetention: 40,
  dryRunLocalOnly: true,
};

export const coreWebhooksProSettingsConfig = {
  id: valdevraCoreWebhooksProManifest.id,
  title: 'Core Webhook Signer & Event Bus Settings',
  description:
    'Configure HMAC-SHA256 signing, replay tolerance windows, lifecycle triggers, and local dry-run retention.',
  schema: coreWebhooksProSettingsSchema,
  defaults: coreWebhooksProSettingsDefaults,
};
