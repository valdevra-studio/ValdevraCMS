import { z } from '@/src/valdevra/zodCompat';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { AI_ENG_BUILDER_PLUGIN_ID } from './manifest';

export const aiEngBuilderSettingsSchema = z.object({
  defaultTargetFramework: z
    .enum(['valdevra-js', 'react-typescript'])
    .describe('Default framework adapter used when scaffolding generated apps'),
  defaultDatabaseAdapter: z
    .enum(['postgresql', 'firestore'])
    .describe('Preferred database target for generated schemas and migrations'),
  incrementalSafeMerge: z
    .boolean()
    .describe('Preserve custom user edits during incremental regeneration'),
  requireApprovalBeforeRelease: z
    .boolean()
    .describe('Require human approval before marking a package release production ready'),
  enforceStrictSdkBoundaries: z
    .boolean()
    .describe('Fail validation when generated code imports core or sibling plugin internals'),
  keepRollbackSnapshots: z
    .boolean()
    .describe('Automatically store pre-upgrade rollback snapshots before version bumps'),
});

export type AiEngBuilderSettings = z.infer<typeof aiEngBuilderSettingsSchema>;

export const AI_ENG_BUILDER_DEFAULTS: AiEngBuilderSettings = {
  defaultTargetFramework: 'valdevra-js',
  defaultDatabaseAdapter: 'postgresql',
  incrementalSafeMerge: true,
  requireApprovalBeforeRelease: true,
  enforceStrictSdkBoundaries: true,
  keepRollbackSnapshots: true,
};

export const aiEngBuilderSettingsConfig = definePluginSettings({
  id: AI_ENG_BUILDER_PLUGIN_ID,
  title: 'AI Software Engineering Builder Settings',
  description:
    'Factory defaults for framework adapters, incremental code generation safety, boundary checks, and release approval gates.',
  schema: aiEngBuilderSettingsSchema,
  defaults: AI_ENG_BUILDER_DEFAULTS,
});
