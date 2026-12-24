import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const PACKAGES_REGISTRY_PLUGIN_ID = 'valdevra-packages-registry' as const;
export const PACKAGES_REGISTRY_VERSION = '1.0.0' as const;
export const PACKAGES_REGISTRY_SERVICE_ID = 'packages-registry:core' as const;

export const valdevraPackagesRegistryManifest: ValdevraPluginManifest = {
  id: PACKAGES_REGISTRY_PLUGIN_ID,
  name: 'Valdevra Packages Registry',
  version: PACKAGES_REGISTRY_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'First-party application-feature package ecosystem managing 150 independent Valdevra.js package specifications across 14 categories, 34 internal Registry modules, DAG dependency resolution, integrity/security scanning, project-scoped install/activation/rollback, Package Factory, and AI Builder discovery.',
  permissions: [
    'routes:admin',
    'ui:menus',
    'ui:slots',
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
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'scrollable-tabs',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
