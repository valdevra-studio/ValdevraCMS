import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { STATE_INSPECTOR_PLUGIN_ID } from './manifest';

const stateInspectorSettingsSchema = v.object({
  redactSensitiveFields: v.boolean().describe('Mask password, token, secret, and apiKey keys in diffs and history.'),
});

export type StateInspectorSettings = Infer<typeof stateInspectorSettingsSchema>;

export const stateInspectorSettingsConfig = definePluginSettings({
  id: STATE_INSPECTOR_PLUGIN_ID,
  title: 'Valdevra State Inspector Settings',
  description: 'Control sensitive key redaction and inspection defaults.',
  schema: stateInspectorSettingsSchema,
  defaults: {
    redactSensitiveFields: true,
  },
});
