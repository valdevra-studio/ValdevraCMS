import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { DESIGN_SYSTEM_STUDIO_PLUGIN_ID } from './manifest';

const dsStudioSettingsSchema = v.object({
  defaultMergeSample: v.string().describe('Initial utility class string loaded into the conflict resolver.'),
});

export type DesignSystemStudioSettings = Infer<typeof dsStudioSettingsSchema>;

export const designSystemStudioSettingsConfig = definePluginSettings({
  id: DESIGN_SYSTEM_STUDIO_PLUGIN_ID,
  title: 'Valdevra Design System Studio Settings',
  description: 'Default utility expression loaded into the live conflict resolver.',
  schema: dsStudioSettingsSchema,
  defaults: {
    defaultMergeSample: 'px-4 py-2 p-6 text-sm text-lg bg-slate-100 bg-slate-900 text-slate-800 hover:bg-blue-600 rounded rounded-xl',
  },
});
