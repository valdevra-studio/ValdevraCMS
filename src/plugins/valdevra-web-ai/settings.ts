import { z } from '@/src/valdevra/zodCompat';
import { definePluginSettings } from '@cmsvaldevra/sdk';
import { WEB_AI_PLUGIN_ID } from './manifest';

export const webAiSettingsSchema = z.object({
  defaultInferenceMode: z
    .enum(['builtin-deterministic', 'local-loopback-ollama', 'local-loopback-openai'])
    .describe('Default inference engine mode. No WebGPU or fake local weights are used.'),
  cpuMaxConcurrency: z
    .number()
    .int()
    .min(1)
    .max(16)
    .describe('Maximum concurrent CPU Compute Engine operations'),
  memoryBudgetMb: z
    .number()
    .int()
    .min(64)
    .max(8192)
    .describe('Soft memory pool budget in MiB for the Valdevra Compute Engine'),
  maxContextTokens: z
    .number()
    .int()
    .min(1024)
    .max(131072)
    .describe('Maximum context window budget enforced by the session manager'),
  requireApprovalForWrites: z
    .boolean()
    .describe('Require explicit human approval before generated changes or component publications apply'),
  allowProjectTrainingOptIn: z
    .boolean()
    .describe('Allow explicitly opted-in project datasets to be registered for fine-tuning jobs (default off)'),
  redactSecretsInPrompts: z
    .boolean()
    .describe('Automatically redact API tokens, bearer headers, and private keys before inference or audit logs'),
  defaultDatabaseTarget: z
    .enum(['postgresql', 'firestore'])
    .describe('Preferred database provider for architecture planning and schema guidance'),
});

export type WebAiSettings = z.infer<typeof webAiSettingsSchema>;

export const WEB_AI_DEFAULTS: WebAiSettings = {
  defaultInferenceMode: 'builtin-deterministic',
  cpuMaxConcurrency: 2,
  memoryBudgetMb: 512,
  maxContextTokens: 8192,
  requireApprovalForWrites: true,
  allowProjectTrainingOptIn: false,
  redactSecretsInPrompts: true,
  defaultDatabaseTarget: 'postgresql',
};

export const webAiSettingsConfig = definePluginSettings({
  id: WEB_AI_PLUGIN_ID,
  title: 'Valdevra Web AI Settings',
  description:
    'Runtime limits for CPU-first Compute Engine execution, context budgeting, approval gates, secret redaction, and explicit training opt-in rules.',
  schema: webAiSettingsSchema,
  defaults: WEB_AI_DEFAULTS,
});
