import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { ICON_STUDIO_PLUGIN_ID } from './manifest';

const iconStudioSettingsSchema = v.object({
  defaultSize: v.number().int().min(12).max(64).describe('Default icon preview size in pixels (12–64).'),
  defaultStrokeWidth: v.number().min(0.75).max(3.5).describe('Default SVG stroke width (0.75–3.5).'),
});

export type IconStudioSettings = Infer<typeof iconStudioSettingsSchema>;

export const iconStudioSettingsConfig = definePluginSettings({
  id: ICON_STUDIO_PLUGIN_ID,
  title: 'Valdevra Icon Studio Settings',
  description: 'Configure default icon preview size and stroke thickness.',
  schema: iconStudioSettingsSchema,
  defaults: {
    defaultSize: 22,
    defaultStrokeWidth: 1.75,
  },
});
