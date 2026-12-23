import { z } from '@/src/valdevra/zodCompat';
import { valdevraAiPlatformManifest } from './manifest';

export const aiPlatformSettingsSchema = z.object({
  workspaceName: z.string().min(1).max(120),
  defaultExecutionTimeoutMs: z.number().int().min(1000).max(300000),
  maxConcurrentExecutions: z.number().int().min(1).max(32),
  maxDelegationDepth: z.number().int().min(1).max(12),
  requireApprovalForExternalTools: z.boolean(),
  emergencyStop: z.boolean(),
  auditRetentionLimit: z.number().int().min(20).max(2000),
  telemetryEnabled: z.boolean(),
});

export type AiPlatformSettings = z.infer<typeof aiPlatformSettingsSchema>;

export const aiPlatformSettingsDefaults: AiPlatformSettings = {
  workspaceName: 'Valdevra Enterprise AI Workspace',
  defaultExecutionTimeoutMs: 30000,
  maxConcurrentExecutions: 4,
  maxDelegationDepth: 4,
  requireApprovalForExternalTools: true,
  emergencyStop: false,
  auditRetentionLimit: 500,
  telemetryEnabled: true,
};

export const aiPlatformSettingsConfig = {
  id: valdevraAiPlatformManifest.id,
  title: 'Valdevra AI Agent Development Platform Settings',
  description:
    'Configure execution limits, delegation depth, approval gates, emergency stop, and audit retention.',
  schema: aiPlatformSettingsSchema,
  defaults: aiPlatformSettingsDefaults,
};
