import React from 'react';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import {
  PackagesRegistryDashboardWidget,
  PackagesRegistryWorkspace,
} from './components/PackagesRegistryWorkspace';
import {
  getPackagesRegistryController,
  PackagesRegistryController,
} from './core/registryController';
import {
  PACKAGES_REGISTRY_PLUGIN_ID,
  PACKAGES_REGISTRY_SERVICE_ID,
  PACKAGES_REGISTRY_VERSION,
  valdevraPackagesRegistryManifest,
} from './manifest';
import {
  DEFAULT_PACKAGES_REGISTRY_SETTINGS,
  packagesRegistrySettingsConfig,
  type PackagesRegistrySettings,
} from './settings';

export {
  PACKAGES_REGISTRY_PLUGIN_ID,
  PACKAGES_REGISTRY_SERVICE_ID,
  PACKAGES_REGISTRY_VERSION,
  DEFAULT_PACKAGES_REGISTRY_SETTINGS,
  valdevraPackagesRegistryManifest,
  packagesRegistrySettingsConfig,
  PackagesRegistryController,
};
export { REGISTRY_INTERNAL_MODULES } from './catalog/internalModules';
export { PACKAGE_CATEGORIES, PACKAGES_150_CATALOG, PACKAGES_150_BY_ID } from './catalog/packages150';
export type { PackagesRegistrySettings };

export const catalogMeta = {
  category: 'Infrastructure',
  tags: [
    'master-plugin',
    'packages-registry',
    'package-factory',
    'dependencies',
    'project-isolation',
    'native',
  ],
};

function resolveController(
  api: ValdevraPluginAPI,
  getSettings: () => PackagesRegistrySettings
): PackagesRegistryController {
  return getPackagesRegistryController(api, getSettings);
}

export const valdevraPackagesRegistryPlugin = defineValdevraPlugin<PackagesRegistrySettings>({
  manifest: valdevraPackagesRegistryManifest,
  settings: packagesRegistrySettingsConfig,
  services: (api, ctx) => ({
    [PACKAGES_REGISTRY_SERVICE_ID]: resolveController(api, ctx.getSettings),
  }),
  adminRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'packages-registry-workspace',
        path: '/admin/packages-registry',
        title: 'Packages Registry',
        priority: 12,
        Component: () => <PackagesRegistryWorkspace controller={controller} />,
      },
    ];
  },
  adminMenus: [
    {
      id: 'packages-registry-menu',
      label: 'Packages Registry',
      path: '/admin/packages-registry',
      group: 'Extensions',
      icon: 'Package',
      order: 68,
    },
  ],
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'admin.dashboard.widgets',
        priority: 58,
        Component: () => <PackagesRegistryDashboardWidget controller={controller} />,
      },
    ];
  },
  commands: () => [
    {
      id: 'packages-registry:open',
      label: 'Open Valdevra Packages Registry',
      group: 'Extensions',
      action: () => {
        const match =
          typeof window !== 'undefined'
            ? window.location.pathname.match(/^\/admin\/projects\/([^/]+)/)
            : null;
        const target =
          match && match[1] !== 'new'
            ? `/admin/projects/${match[1]}/ext/${PACKAGES_REGISTRY_PLUGIN_ID}/packages-registry-workspace`
            : '/admin/packages-registry';
        navigateValdevra(target);
      },
    },
  ],
});

export default valdevraPackagesRegistryPlugin;
