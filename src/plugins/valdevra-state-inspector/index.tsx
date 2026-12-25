import React from 'react';
import { defineValdevraPlugin, navigateValdevra } from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { valdevraStateInspectorManifest } from './manifest';
import { stateInspectorSettingsConfig, type StateInspectorSettings } from './settings';
import { StateInspectorView } from './components/StateInspectorView';

export { valdevraStateInspectorManifest, stateInspectorSettingsConfig };

export const valdevraStateInspectorPlugin = defineValdevraPlugin<StateInspectorSettings>({
  manifest: valdevraStateInspectorManifest,
  settings: stateInspectorSettingsConfig,
  adminRoutes: (_api, ctx) => [
    {
      id: 'state-inspector-page',
      path: '/admin/state-inspector',
      title: 'State Inspector',
      priority: 44,
      Component: () => <StateInspectorView getSettings={ctx.getSettings} />,
    },
  ],
  adminMenus: [
    {
      id: 'state-inspector-menu',
      label: 'State Inspector',
      path: '/admin/state-inspector',
      group: 'Extensions',
      icon: 'Database',
      order: 45,
    },
  ],
  commands: () => [
    {
      id: 'open-state-inspector',
      label: 'Open Valdevra State Inspector',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath('valdevra-state-inspector', 'state-inspector-page', '/admin/state-inspector')
        ),
    },
  ],
});

export default valdevraStateInspectorPlugin;
