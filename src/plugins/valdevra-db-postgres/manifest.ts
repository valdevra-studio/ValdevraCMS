import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const POSTGRES_PROVIDER_PLUGIN_ID = 'valdevra-db-postgres' as const;

export const valdevraDbPostgresManifest: ValdevraPluginManifest = {
  id: POSTGRES_PROVIDER_PLUGIN_ID,
  name: 'PostgreSQL Database Provider',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Official independent PostgreSQL provider plugin for MULTI-DATABASE. Execution runs strictly server-side via pooled TLS connections, parameterized SQL, and transactional migrations.',
  dependencies: {
    'valdevra-multi-database': '^1.0.0',
  },
  permissions: ['services:register', 'services:consume', 'settings:read', 'settings:write', 'hooks:read'],
};
