import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreRevisionsProManifest } from './manifest';

export const coreRevisionsProSettingsSchema = z.object({
  autoPruneBeyondLimit: z.boolean(),
  retainedRevisionsCap: z.number().int().min(5).max(100),
  requireNoteOnPublish: z.boolean(),
  trackFieldLevelDiffs: z.boolean(),
  protectPublishedSnapshots: z.boolean(),
  snapshotTagPrefix: z.string().min(1).max(24),
  warnWhenUnsavedRevisionsExceed: z.number().int().min(3).max(50),
});

export type CoreRevisionsProSettings = z.infer<typeof coreRevisionsProSettingsSchema>;

export const coreRevisionsProSettingsDefaults: CoreRevisionsProSettings = {
  autoPruneBeyondLimit: true,
  retainedRevisionsCap: 30,
  requireNoteOnPublish: false,
  trackFieldLevelDiffs: true,
  protectPublishedSnapshots: true,
  snapshotTagPrefix: 'rev',
  warnWhenUnsavedRevisionsExceed: 20,
};

export const coreRevisionsProSettingsConfig = {
  id: valdevraCoreRevisionsProManifest.id,
  title: 'Core Revisions & Diff Vault Settings',
  description:
    'Configure revision history caps, published snapshot protection, tag prefixes, and field-level diff summaries.',
  schema: coreRevisionsProSettingsSchema,
  defaults: coreRevisionsProSettingsDefaults,
};
