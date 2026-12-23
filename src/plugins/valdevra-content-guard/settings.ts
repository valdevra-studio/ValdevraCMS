import { z } from '@/src/valdevra/zodCompat';
import { valdevraContentGuardManifest } from './manifest';

export const contentGuardSettingsSchema = z.object({
  enforceUniqueHeadline: z.boolean(),
  requireExcerptOnPublish: z.boolean(),
  calloutLabel: z.string().min(1).max(60),
});

export type ContentGuardSettings = z.infer<typeof contentGuardSettingsSchema>;

export const contentGuardSettingsDefaults: ContentGuardSettings = {
  enforceUniqueHeadline: true,
  requireExcerptOnPublish: false,
  calloutLabel: 'Editorial Note',
};

export const contentGuardSettingsConfig = {
  id: valdevraContentGuardManifest.id,
  title: 'Content Guardrails Configuration',
  description: 'Configure editorial callouts and pre-save content checks.',
  schema: contentGuardSettingsSchema,
  defaults: contentGuardSettingsDefaults,
};
