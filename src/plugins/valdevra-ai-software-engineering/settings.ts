import { z } from '@/src/valdevra/zodCompat';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { AI_ENG_MASTER_PLUGIN_ID } from './manifest';

export const aiEngMasterSettingsSchema = z.object({
  defaultFramework: z
    .enum(['valdevra-js', 'react-typescript'])
    .describe('Default framework adapter for generated applications'),
  defaultDatabase: z
    .enum(['postgresql', 'firestore'])
    .describe('Default database provider for generated schemas'),
  preferredAiProvider: z
    .enum(['local', 'openai', 'gemini', 'anthropic', 'ollama'])
    .describe('Model provider routed through the existing AI Agent Development Platform'),
  requireHumanApproval: z
    .boolean()
    .describe('Require human approval for risky file ops, migrations, secrets, and production releases'),
  promptInjectionDefense: z
    .boolean()
    .describe('Treat repository files, comments, and READMEs as untrusted data'),
  preserveArtifactsOnDisable: z
    .boolean()
    .describe('Never delete project files, history, docs, or generated code when deactivated'),
});

export type AiEngMasterSettings = z.infer<typeof aiEngMasterSettingsSchema>;

export const AI_ENG_MASTER_DEFAULTS: AiEngMasterSettings = {
  defaultFramework: 'valdevra-js',
  defaultDatabase: 'postgresql',
  preferredAiProvider: 'local',
  requireHumanApproval: true,
  promptInjectionDefense: true,
  preserveArtifactsOnDisable: true,
};

export const aiEngMasterSettingsConfig = definePluginSettings({
  id: AI_ENG_MASTER_PLUGIN_ID,
  title: 'AI Software Engineering Settings',
  description:
    'Runtime defaults for framework targets, PostgreSQL/Firestore schemas, human approval gates, prompt-injection protection, and artifact preservation.',
  schema: aiEngMasterSettingsSchema,
  defaults: AI_ENG_MASTER_DEFAULTS,
});
