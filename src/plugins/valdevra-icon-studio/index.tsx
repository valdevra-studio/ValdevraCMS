import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraIconStudioManifest } from './manifest';
import { iconStudioSettingsConfig, type IconStudioSettings } from './settings';
import { IconStudioView } from './components/IconStudioView';

export { valdevraIconStudioManifest, iconStudioSettingsConfig };

export const valdevraIconStudioPlugin = defineValdevraPlugin<IconStudioSettings>({
  manifest: valdevraIconStudioManifest,
  settings: iconStudioSettingsConfig,
  adminRoutes: (_api, ctx) => [
    {
      id: 'icon-studio-page',
      path: '/admin/icon-studio',
      title: 'Icon Studio',
      priority: 42,
      Component: () => <IconStudioView getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'icon-studio-menu',
      label: 'Icon Studio',
      path: '/admin/icon-studio',
      group: 'Extensions',
      icon: 'Palette',
      order: 43,
    },
  ],
  commands: () => [
    {
      id: 'open-icon-studio',
      label: 'Open Valdevra Icon Studio',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath('valdevra-icon-studio', 'icon-studio-page', '/admin/icon-studio')
        ),
    },
  ],
});

export default valdevraIconStudioPlugin;
