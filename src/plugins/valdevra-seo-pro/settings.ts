import { z } from '@/src/valdevra/zodCompat';
import { valdevraSeoProManifest } from './manifest';

export const seoProSettingsSchema = z.object({
  titleSuffix: z.string().max(80),
  defaultRobots: z.enum(['index, follow', 'noindex, follow', 'noindex, nofollow']),
  enableOpenGraph: z.boolean(),
});

export type SeoProSettings = z.infer<typeof seoProSettingsSchema>;

export const seoProSettingsDefaults: SeoProSettings = {
  titleSuffix: ' — Valdevra Editorial',
  defaultRobots: 'index, follow',
  enableOpenGraph: true,
};

export const seoProSettingsConfig = {
  id: valdevraSeoProManifest.id,
  title: 'SEO Pro Configuration',
  description: 'Configure global metadata suffix and indexing directives.',
  schema: seoProSettingsSchema,
  defaults: seoProSettingsDefaults,
};
