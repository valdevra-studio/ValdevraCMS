import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraMotionStudioManifest } from './manifest';
import { motionStudioSettingsConfig, type MotionStudioSettings } from './settings';
import { MotionStudioView } from './components/MotionStudioView';

export { valdevraMotionStudioManifest, motionStudioSettingsConfig };

export const valdevraMotionStudioPlugin = defineValdevraPlugin<MotionStudioSettings>({
  manifest: valdevraMotionStudioManifest,
  settings: motionStudioSettingsConfig,
  adminRoutes: (_api, ctx) => [
    {
      id: 'motion-studio-page',
      path: '/admin/motion-studio',
      title: 'Motion Studio',
      priority: 45,
      Component: () => <MotionStudioView getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'motion-studio-menu',
      label: 'Motion Studio',
      path: '/admin/motion-studio',
      group: 'Extensions',
      icon: 'Zap',
      order: 46,
    },
  ],
  commands: () => [
    {
      id: 'open-motion-studio',
      label: 'Open Valdevra Motion Studio',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath('valdevra-motion-studio', 'motion-studio-page', '/admin/motion-studio')
        ),
    },
  ],
});

export default valdevraMotionStudioPlugin;
