import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreCliSyncManifest } from './manifest';

export const coreCliSyncSettingsSchema = z.object({
  bundleSchemaVersion: z.enum(['1.0', '1.1']),
  includeManifestChecksums: z.boolean(),
  includeSettingsSchemas: z.boolean(),
  stripSensitiveDefaults: z.boolean(),
  enforceKebabFolderNaming: z.boolean(),
  requireReadmeInBundles: z.boolean(),
  defaultExportAuthor: z.string().min(2).max(80),
});

export type CoreCliSyncSettings = z.infer<typeof coreCliSyncSettingsSchema>;

export const coreCliSyncSettingsDefaults: CoreCliSyncSettings = {
  bundleSchemaVersion: '1.1',
  includeManifestChecksums: true,
  includeSettingsSchemas: true,
  stripSensitiveDefaults: true,
  enforceKebabFolderNaming: true,
  requireReadmeInBundles: false,
  defaultExportAuthor: 'ValdevraCMS Core Studio',
};

export const coreCliSyncSettingsConfig = {
  id: valdevraCoreCliSyncManifest.id,
  title: 'Core Portable Bundle & SDK Export Settings',
  description:
    'Configure bundle package format versions, checksum inclusion, schema export rules, and kebab-case validation.',
  schema: coreCliSyncSettingsSchema,
  defaults: coreCliSyncSettingsDefaults,
};
