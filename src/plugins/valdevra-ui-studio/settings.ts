import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { UI_STUDIO_PLUGIN_ID } from './manifest';

const uiStudioSettingsSchema = v.object({
  defaultViewport: v.enum(['mobile', 'tablet', 'desktop']).describe('Initial preview frame width in UI Studio.'),
  showResolvedClasses: v.boolean().describe('Show merged utility class output alongside rendered previews.'),
});

export type UiStudioSettings = Infer<typeof uiStudioSettingsSchema>;

export const uiStudioSettingsConfig = definePluginSettings({
  id: UI_STUDIO_PLUGIN_ID,
  title: 'Valdevra UI Studio Settings',
  description: 'Configure default preview viewport and live class inspection visibility.',
  schema: uiStudioSettingsSchema,
  defaults: {
    defaultViewport: 'desktop',
    showResolvedClasses: true,
  },
});
