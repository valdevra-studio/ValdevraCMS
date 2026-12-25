import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraUiStudioManifest } from './manifest';
import { uiStudioSettingsConfig, type UiStudioSettings } from './settings';
import { UiStudioView } from './components/UiStudioView';

export { valdevraUiStudioManifest, uiStudioSettingsConfig };

export const valdevraUiStudioPlugin = defineValdevraPlugin<UiStudioSettings>({
  manifest: valdevraUiStudioManifest,
  settings: uiStudioSettingsConfig,
  adminRoutes: (_api, ctx) => [
    {
      id: 'ui-studio-page',
      path: '/admin/ui-studio',
      title: 'UI Studio',
      priority: 40,
      Component: () => <UiStudioView getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'ui-studio-menu',
      label: 'UI Studio',
      path: '/admin/ui-studio',
      group: 'Extensions',
      icon: 'Component',
      order: 41,
    },
  ],
  commands: () => [
    {
      id: 'open-ui-studio',
      label: 'Open Valdevra UI Studio',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath('valdevra-ui-studio', 'ui-studio-page', '/admin/ui-studio')
        ),
    },
  ],
});

export default valdevraUiStudioPlugin;
