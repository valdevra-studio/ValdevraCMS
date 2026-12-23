import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';
import { DATABASE_CONTRACT_VERSION } from '@/src/valdevra/database';

export const MULTI_DATABASE_PLUGIN_ID = 'valdevra-multi-database' as const;
export const MULTI_DATABASE_VERSION = '1.0.0' as const;
export const MULTI_DATABASE_CONTRACT_VERSION = DATABASE_CONTRACT_VERSION;

/**
 * Plugins that MUST only be installed and activated within an explicit project context.
 * Global Studio installation is forbidden and enforced in both backend routes and kernel guard.
 */
export const PROJECT_ONLY_DATABASE_PLUGIN_IDS: ReadonlySet<string> = new Set([
  MULTI_DATABASE_PLUGIN_ID,
  'valdevra-db-postgres',
  'valdevra-db-firestore',
]);

export function isProjectOnlyDatabasePluginId(pluginId: string): boolean {
  return PROJECT_ONLY_DATABASE_PLUGIN_IDS.has(pluginId) || pluginId.startsWith('valdevra-db-');
}

export const valdevraMultiDatabaseManifest: ValdevraPluginManifest = {
  id: MULTI_DATABASE_PLUGIN_ID,
  name: 'MULTI-DATABASE Master Plugin',
  version: MULTI_DATABASE_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Project-scoped enterprise database orchestration master plugin with independent provider plugins (PostgreSQL, Firestore, and planned engines), deterministic routing, migrations, backups, observability, and portability analysis.',
  permissions: [
    'routes:admin',
    'ui:menus',
    'ui:notify',
    'commands:register',
    'services:register',
    'services:consume',
    'storage:read',
    'storage:write',
    'settings:read',
    'settings:write',
    'hooks:read',
  ],
};
