import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraDesignSystemStudioManifest } from './manifest';
import {
  designSystemStudioSettingsConfig,
  type DesignSystemStudioSettings,
} from './settings';
import { DesignSystemStudioView } from './components/DesignSystemStudioView';

export { valdevraDesignSystemStudioManifest, designSystemStudioSettingsConfig };

export const valdevraDesignSystemStudioPlugin = defineValdevraPlugin<DesignSystemStudioSettings>({
  manifest: valdevraDesignSystemStudioManifest,
  settings: designSystemStudioSettingsConfig,
  adminRoutes: (_api, ctx) => [
    {
      id: 'design-system-studio-page',
      path: '/admin/design-system-studio',
      title: 'Design System Studio',
      priority: 43,
      Component: () => <DesignSystemStudioView getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'design-system-studio-menu',
      label: 'Design System',
      path: '/admin/design-system-studio',
      group: 'Extensions',
      icon: 'Layers',
      order: 44,
    },
  ],
  commands: () => [
    {
      id: 'open-design-system-studio',
      label: 'Open Valdevra Design System Studio',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath(
            'valdevra-design-system-studio',
            'design-system-studio-page',
            '/admin/design-system-studio'
          )
        ),
    },
  ],
});

export default valdevraDesignSystemStudioPlugin;
