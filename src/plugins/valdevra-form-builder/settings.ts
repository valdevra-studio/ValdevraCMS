import { v, type Infer } from '@/src/valdevra/validator';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { FORM_BUILDER_PLUGIN_ID } from './manifest';

const formBuilderSettingsSchema = v.object({
  allowSubmissionHistory: v.boolean().describe('Store validated local test submissions for inspection.'),
  maxStoredSubmissions: v.number().int().min(10).max(500).describe('Maximum retained test submissions (10–500).'),
});

export type FormBuilderSettings = Infer<typeof formBuilderSettingsSchema>;

export const formBuilderSettingsConfig = definePluginSettings({
  id: FORM_BUILDER_PLUGIN_ID,
  title: 'Valdevra Form Builder Settings',
  description: 'Control local submission retention and validation defaults.',
  schema: formBuilderSettingsSchema,
  defaults: {
    allowSubmissionHistory: true,
    maxStoredSubmissions: 100,
  },
});
