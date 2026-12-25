import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraDeveloperToolsManifest } from './manifest';
import { developerToolsSettingsConfig, type DeveloperToolsSettings } from './settings';
import { DeveloperToolsView } from './components/DeveloperToolsView';

export { valdevraDeveloperToolsManifest, developerToolsSettingsConfig };

export const valdevraDeveloperToolsPlugin = defineValdevraPlugin<DeveloperToolsSettings>({
  manifest: valdevraDeveloperToolsManifest,
  settings: developerToolsSettingsConfig,
  adminRoutes: (api, ctx) => [
    {
      id: 'developer-tools-page',
      path: '/admin/developer-tools',
      title: 'Developer Tools',
      priority: 46,
      Component: () => <DeveloperToolsView api={api} getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'developer-tools-menu',
      label: 'Developer Tools',
      path: '/admin/developer-tools',
      group: 'Extensions',
      icon: 'Bug',
      order: 47,
    },
  ],
  commands: () => [
    {
      id: 'open-developer-tools',
      label: 'Open Valdevra Developer Tools',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath('valdevra-developer-tools', 'developer-tools-page', '/admin/developer-tools')
        ),
    },
  ],
});

export default valdevraDeveloperToolsPlugin;
