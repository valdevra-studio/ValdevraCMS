import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { POSTGRES_PROVIDER_PLUGIN_ID, valdevraDbPostgresManifest } from './manifest';
import { postgresProviderSettingsConfig, type PostgresProviderSettings } from './settings';

export { POSTGRES_PROVIDER_PLUGIN_ID, valdevraDbPostgresManifest, postgresProviderSettingsConfig };
export type { PostgresProviderSettings };

/**
 * Browser-safe, self-contained PostgreSQL provider plugin descriptor.
 * Database driver execution runs strictly server-side and is never bundled into client assets.
 */
export const valdevraDbPostgresPlugin = defineValdevraPlugin<PostgresProviderSettings>({
  manifest: valdevraDbPostgresManifest,
  settings: postgresProviderSettingsConfig,
  services: (_api, ctx) => ({
    'database-provider:postgres': {
      id: POSTGRES_PROVIDER_PLUGIN_ID,
      engineKind: 'relational',
      executionMode: 'server-only',
      getDefaults: () => {
        const s = ctx.getSettings();
        return {
          defaultSslMode: s.defaultSslMode,
          defaultPoolMax: s.defaultPoolMax,
        };
      },
    },
  }),
});

export default valdevraDbPostgresPlugin;
