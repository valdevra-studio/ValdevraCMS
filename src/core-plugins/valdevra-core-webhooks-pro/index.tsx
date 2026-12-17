import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreWebhooksProManifest } from './manifest';
import { coreWebhooksProSettingsConfig, type CoreWebhooksProSettings } from './settings';

export { valdevraCoreWebhooksProManifest, coreWebhooksProSettingsConfig };

export interface CoreWebhookEnvelope {
  id: string;
  event: string;
  timestampSec: number;
  signed: boolean;
  dryRun: boolean;
  signatureHeader?: string;
}

const WEBHOOK_QUEUE_KEY = 'core_webhook_envelopes_v1';

export function buildWebhookEventEnvelope(
  eventName: string,
  timestampSec: number,
  signed: boolean,
  dryRun: boolean,
  signatureHeader?: string
): CoreWebhookEnvelope {
  return {
    id: `wh-${eventName}-${timestampSec}`,
    event: eventName,
    timestampSec,
    signed,
    dryRun,
    ...(signatureHeader ? { signatureHeader } : {}),
  };
}

export function shouldDispatchEvent(
  eventName: string,
  flags: Pick<
    CoreWebhooksProSettings,
    'dispatchOnContentPublish' | 'dispatchOnThemeSwitch' | 'dispatchOnPluginToggle'
  >
): boolean {
  if (eventName.startsWith('content:')) return flags.dispatchOnContentPublish;
  if (eventName.startsWith('theme:')) return flags.dispatchOnThemeSwitch;
  if (eventName.startsWith('plugin:')) return flags.dispatchOnPluginToggle;
  return true;
}

export const valdevraCoreWebhooksProPlugin = defineValdevraPlugin<CoreWebhooksProSettings>({
  manifest: valdevraCoreWebhooksProManifest,
  settings: coreWebhooksProSettingsConfig,
  services: (api, ctx) => ({
    'core:webhooks-pro': {
      prepareEnvelope: async (eventName: string, payload: Record<string, unknown>, secret = '') => {
        const s = ctx.getSettings();
        const ts = Math.floor(new Date().getTime() / 1000);
        let sigHeader: string | undefined;
        if (s.signPayloadsWithHmac && secret) {
          const res = await api.security.signWebhookPayload(payload, secret, { timestamp: ts });
          sigHeader = res.header;
        }
        return buildWebhookEventEnvelope(
          eventName,
          ts,
          Boolean(sigHeader),
          s.dryRunLocalOnly,
          sigHeader
        );
      },
      verifyEnvelope: async (
        payload: Record<string, unknown>,
        header: string,
        secret: string
      ) =>
        api.security.verifyWebhookSignature(payload, header, secret, {
          toleranceSeconds: ctx.getSettings().replayToleranceSeconds,
        }),
      listQueuedEnvelopes: async () =>
        (await api.storage.get<CoreWebhookEnvelope[]>(WEBHOOK_QUEUE_KEY)) ?? [],
    },
  }),
  hooks: (api, ctx) => {
    const recordEvent = async (eventName: string) => {
      const s = ctx.getSettings();
      if (!shouldDispatchEvent(eventName, s)) return;
      const existing = (await api.storage.get<CoreWebhookEnvelope[]>(WEBHOOK_QUEUE_KEY)) ?? [];
      const env = buildWebhookEventEnvelope(
        eventName,
        Math.floor(new Date().getTime() / 1000),
        s.signPayloadsWithHmac,
        s.dryRunLocalOnly
      );
      await api.storage.set(WEBHOOK_QUEUE_KEY, [env, ...existing].slice(0, s.maxQueueRetention));
    };

    return {
      actions: [
        { hook: 'content:afterSave', priority: 15, handler: () => recordEvent('content:afterSave') },
        { hook: 'content:afterDelete', priority: 15, handler: () => recordEvent('content:afterDelete') },
        { hook: 'theme:switched', priority: 15, handler: () => recordEvent('theme:switched') },
        { hook: 'plugin:activated', priority: 15, handler: () => recordEvent('plugin:activated') },
        { hook: 'plugin:deactivated', priority: 15, handler: () => recordEvent('plugin:deactivated') },
      ],
    };
  },
  commands: (api, ctx) => [
    {
      id: 'core-webhooks-clear',
      label: 'Core Webhooks: Flush Local Signed Event Queue',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const existing = (await api.storage.get<CoreWebhookEnvelope[]>(WEBHOOK_QUEUE_KEY)) ?? [];
        await api.storage.set(WEBHOOK_QUEUE_KEY, []);
        api.ui.notify({
          title: 'Core Webhook Queue Flushed',
          description: `Cleared ${existing.length} envelope(s) (tolerance ${s.replayToleranceSeconds}s, cap ${s.maxQueueRetention}).`,
          variant: 'success',
        });
      },
    },
  ],
});

export default valdevraCoreWebhooksProPlugin;
