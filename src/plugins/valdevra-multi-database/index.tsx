import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import {
  MULTI_DATABASE_CONTRACT_VERSION,
  MULTI_DATABASE_PLUGIN_ID,
  MULTI_DATABASE_VERSION,
  isProjectOnlyDatabasePluginId,
  valdevraMultiDatabaseManifest,
} from './manifest';
import {
  MULTI_DATABASE_DEFAULTS,
  multiDatabaseSettingsConfig,
  type MultiDatabaseSettings,
} from './settings';
import { OFFICIAL_DATABASE_PROVIDER_CATALOG } from './core/providerCatalog';
import {
  DEFAULT_MODULE_ROUTING_RULES,
  analyzeDatabasePortability,
  createDefaultDataOwnership,
  resolveModuleConnection,
} from './core/routingEngine';
import { multiDatabaseApi } from './core/orchestrator';
import { MultiDatabaseWorkspace } from './components/MultiDatabaseWorkspace';
import { createProjectCacheNamespace, ProjectOutboxLedger } from './core/resilience';

export {
  MULTI_DATABASE_PLUGIN_ID,
  MULTI_DATABASE_VERSION,
  MULTI_DATABASE_CONTRACT_VERSION,
  MULTI_DATABASE_DEFAULTS,
  isProjectOnlyDatabasePluginId,
  valdevraMultiDatabaseManifest,
  multiDatabaseSettingsConfig,
  OFFICIAL_DATABASE_PROVIDER_CATALOG,
  DEFAULT_MODULE_ROUTING_RULES,
  analyzeDatabasePortability,
  createDefaultDataOwnership,
  resolveModuleConnection,
  createProjectCacheNamespace,
  ProjectOutboxLedger,
  multiDatabaseApi,
  MultiDatabaseWorkspace,
};
export type { MultiDatabaseSettings };

/**
 * Browser-safe MULTI-DATABASE Master Plugin definition.
 * Must only be installed inside an explicit project context — global Studio activation
 * is rejected by both the CMS kernel guard and backend API routes (`STUDIO_SCOPE_FORBIDDEN`).
 */
export const valdevraMultiDatabasePlugin = defineValdevraPlugin<MultiDatabaseSettings>({
  manifest: valdevraMultiDatabaseManifest,
  settings: multiDatabaseSettingsConfig,
  services: () => ({
    'multi-database:core': {
      pluginId: MULTI_DATABASE_PLUGIN_ID,
      version: MULTI_DATABASE_VERSION,
      contractVersion: MULTI_DATABASE_CONTRACT_VERSION,
      scope: 'project-only',
      providerCatalog: OFFICIAL_DATABASE_PROVIDER_CATALOG,
      resolveModuleConnection,
      analyzeDatabasePortability,
    },
  }),
});

export default valdevraMultiDatabasePlugin;
