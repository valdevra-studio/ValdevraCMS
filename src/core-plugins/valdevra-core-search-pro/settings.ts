import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreSearchProManifest } from './manifest';

export const coreSearchProSettingsSchema = z.object({
  titleWeight: z.number().int().min(1).max(10),
  excerptWeight: z.number().int().min(1).max(10),
  bodyWeight: z.number().int().min(1).max(10),
  minQueryLength: z.number().int().min(1).max(5),
  includeDraftsInAdminSearch: z.boolean(),
  maxResultsPerQuery: z.number().int().min(5).max(50),
  enableFuzzyStemming: z.boolean(),
});

export type CoreSearchProSettings = z.infer<typeof coreSearchProSettingsSchema>;

export const coreSearchProSettingsDefaults: CoreSearchProSettings = {
  titleWeight: 6,
  excerptWeight: 3,
  bodyWeight: 2,
  minQueryLength: 2,
  includeDraftsInAdminSearch: true,
  maxResultsPerQuery: 12,
  enableFuzzyStemming: true,
};

export const coreSearchProSettingsConfig = {
  id: valdevraCoreSearchProManifest.id,
  title: 'Core Full-Text Search Settings',
  description:
    'Tune weighted search ranking factors, token minimum length, draft indexing visibility, and fuzzy prefix stemming.',
  schema: coreSearchProSettingsSchema,
  defaults: coreSearchProSettingsDefaults,
};
