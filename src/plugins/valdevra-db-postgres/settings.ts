import { z } from '@/src/valdevra/zodCompat';
import { POSTGRES_PROVIDER_PLUGIN_ID } from './manifest';

export const postgresProviderSettingsSchema = z.object({
  defaultSslMode: z.enum(['require', 'verify-full', 'disable']),
  defaultPoolMax: z.number().int().min(1).max(30),
});

export type PostgresProviderSettings = z.infer<typeof postgresProviderSettingsSchema>;

export const postgresProviderSettingsConfig = {
  id: POSTGRES_PROVIDER_PLUGIN_ID,
  title: 'PostgreSQL Provider Settings',
  description: 'Server-side defaults for PostgreSQL connections registered in this project.',
  schema: postgresProviderSettingsSchema,
  defaults: {
    defaultSslMode: 'require' as const,
    defaultPoolMax: 10,
  },
};
