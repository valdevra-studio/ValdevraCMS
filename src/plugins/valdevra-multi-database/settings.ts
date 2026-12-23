import { z } from '@/src/valdevra/zodCompat';
import { MULTI_DATABASE_PLUGIN_ID } from './manifest';

export const multiDatabaseSettingsSchema = z.object({
  defaultEnvironment: z.enum(['development', 'testing', 'staging', 'production']),
  queryTimeoutMs: z.number().int().min(500).max(60_000),
  maxQueryRows: z.number().int().min(1).max(1_000),
  enforceReadOnlyOnReplicas: z.boolean(),
  backupRetentionDays: z.number().int().min(1).max(3_650),
  rpoTargetMinutes: z.number().int().min(1).max(10_080),
  rtoTargetMinutes: z.number().int().min(1).max(10_080),
  enableCircuitBreaker: z.boolean(),
  circuitFailureThreshold: z.number().int().min(2).max(20),
  allowDestructiveProductionRestore: z.boolean(),
});

export type MultiDatabaseSettings = z.infer<typeof multiDatabaseSettingsSchema>;

export const MULTI_DATABASE_DEFAULTS: MultiDatabaseSettings = {
  defaultEnvironment: 'development',
  queryTimeoutMs: 10_000,
  maxQueryRows: 200,
  enforceReadOnlyOnReplicas: true,
  backupRetentionDays: 30,
  rpoTargetMinutes: 60,
  rtoTargetMinutes: 30,
  enableCircuitBreaker: true,
  circuitFailureThreshold: 5,
  allowDestructiveProductionRestore: false,
};

export const multiDatabaseSettingsConfig = {
  id: MULTI_DATABASE_PLUGIN_ID,
  title: 'MULTI-DATABASE Settings',
  description:
    'Project-scoped defaults for connection safety, query limits, backup retention, and circuit breaker protection.',
  schema: multiDatabaseSettingsSchema,
  defaults: MULTI_DATABASE_DEFAULTS,
};
