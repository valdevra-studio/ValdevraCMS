import { z } from '@/src/valdevra/zodCompat';
import { valdevraAuthorBioManifest } from './manifest';

export const authorBioSettingsSchema = z.object({
  labelPrefix: z.string().min(1).max(40),
  showRoleBadge: z.boolean(),
  showOnPages: z.boolean(),
});

export type AuthorBioSettings = z.infer<typeof authorBioSettingsSchema>;

export const authorBioSettingsDefaults: AuthorBioSettings = {
  labelPrefix: 'Written by',
  showRoleBadge: true,
  showOnPages: false,
};

export const authorBioSettingsConfig = {
  id: valdevraAuthorBioManifest.id,
  title: 'Author Spotlight Settings',
  description: 'Configure author card visibility and attribution labels.',
  schema: authorBioSettingsSchema,
  defaults: authorBioSettingsDefaults,
};
