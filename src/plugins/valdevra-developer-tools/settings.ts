import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { DEVTOOLS_PLUGIN_ID } from './manifest';

const devToolsSettingsSchema = v.object({
  showMigrationMatrix: v.boolean().describe('Display the live nine-package native migration matrix.'),
});

export type DeveloperToolsSettings = Infer<typeof devToolsSettingsSchema>;

export const developerToolsSettingsConfig = definePluginSettings({
  id: DEVTOOLS_PLUGIN_ID,
  title: 'Valdevra Developer Tools Settings',
  description: 'Control visibility of native module migration reports.',
  schema: devToolsSettingsSchema,
  defaults: {
    showMigrationMatrix: true,
  },
});
