import { z } from '@/src/valdevra/zodCompat';
import { valdevraTocManifest } from './manifest';

export const tocSettingsSchema = z.object({
  headingTitle: z.string().min(1).max(60),
  minHeadings: z.number().int().min(1).max(10),
  includeSubheadings: z.boolean(),
});

export type TocSettings = z.infer<typeof tocSettingsSchema>;

export const tocSettingsDefaults: TocSettings = {
  headingTitle: 'On This Page',
  minHeadings: 1,
  includeSubheadings: true,
};

export const tocSettingsConfig = {
  id: valdevraTocManifest.id,
  title: 'Table of Contents Settings',
  description: 'Control heading depth and minimum threshold for sidebar outline.',
  schema: tocSettingsSchema,
  defaults: tocSettingsDefaults,
};
