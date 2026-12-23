import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { MOTION_STUDIO_PLUGIN_ID } from './manifest';

const motionStudioSettingsSchema = v.object({
  respectReducedMotion: v.boolean().describe('Honor OS prefers-reduced-motion preference during previews.'),
});

export type MotionStudioSettings = Infer<typeof motionStudioSettingsSchema>;

export const motionStudioSettingsConfig = definePluginSettings({
  id: MOTION_STUDIO_PLUGIN_ID,
  title: 'Valdevra Motion Studio Settings',
  description: 'Default reduced-motion preference for animation previews.',
  schema: motionStudioSettingsSchema,
  defaults: {
    respectReducedMotion: true,
  },
});
