import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreBackupSnapshotsManifest } from './manifest';

export const coreBackupSnapshotsSettingsSchema = z.object({
  includeMediaManifest: z.boolean(),
  includePluginSettings: z.boolean(),
  includeThemeCustomizers: z.boolean(),
  autoCheckpointBeforeBulkEdit: z.boolean(),
  maxStoredCheckpoints: z.number().int().min(3).max(25),
  compressionHint: z.enum(['compact', 'readable']),
  snapshotLabelPrefix: z.string().min(1).max(32),
});

export type CoreBackupSnapshotsSettings = z.infer<typeof coreBackupSnapshotsSettingsSchema>;

export const coreBackupSnapshotsSettingsDefaults: CoreBackupSnapshotsSettings = {
  includeMediaManifest: true,
  includePluginSettings: true,
  includeThemeCustomizers: true,
  autoCheckpointBeforeBulkEdit: false,
  maxStoredCheckpoints: 10,
  compressionHint: 'compact',
  snapshotLabelPrefix: 'core-ckpt',
};

export const coreBackupSnapshotsSettingsConfig = {
  id: valdevraCoreBackupSnapshotsManifest.id,
  title: 'Core Snapshot & Migration Settings',
  description:
    'Control snapshot manifest scope, retained local checkpoint limits, JSON formatting hint, and label prefix.',
  schema: coreBackupSnapshotsSettingsSchema,
  defaults: coreBackupSnapshotsSettingsDefaults,
};
