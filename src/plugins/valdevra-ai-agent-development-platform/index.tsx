import React from 'react';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import { AI_PLATFORM_PLUGIN_ID, valdevraAiPlatformManifest } from './manifest';
import { aiPlatformSettingsConfig, type AiPlatformSettings } from './settings';
import { AiPlatformController } from './core/platformController';
import {
  AiPlatformDashboardWidget,
  AiPlatformWorkspace,
} from './components/AiPlatformWorkspace';

export { AI_PLATFORM_PLUGIN_ID, valdevraAiPlatformManifest, aiPlatformSettingsConfig };
export { AiPlatformController };
export { AI_PLATFORM_MODULES } from './modules/catalog';
export type { AiPlatformSettings };

const controllerMap = new WeakMap<object, AiPlatformController>();

function resolveController(
  api: ValdevraPluginAPI,
  getSettings: () => AiPlatformSettings
): AiPlatformController {
  let ctrl = controllerMap.get(api);
  if (!ctrl) {
    ctrl = new AiPlatformController(api, getSettings);
    controllerMap.set(api, ctrl);
  }
  return ctrl;
}

export const valdevraAiPlatformPlugin = defineValdevraPlugin<AiPlatformSettings>({
  manifest: valdevraAiPlatformManifest,
  settings: aiPlatformSettingsConfig,
  onActivate: async (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    await controller.hydrate();
  },
  onDeactivate: async (api) => {
    const controller = controllerMap.get(api);
    if (controller) {
      await controller.shutdown();
    }
  },
  services: (api, ctx) => ({
    'ai-platform:core': resolveController(api, ctx.getSettings),
  }),
  adminRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'ai-platform-workspace',
        path: '/admin/ai-platform',
        title: 'AI Agent Platform',
        priority: 10,
        Component: () => <AiPlatformWorkspace controller={controller} />,
      },
    ];
  },
  adminMenus: [
    {
      id: 'ai-agent-platform',
      label: 'AI Platform',
      path: '/admin/ai-platform',
      group: 'Extensions',
      icon: 'Cpu',
      order: 10,
    },
  ],
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'admin.dashboard.widgets',
        priority: 8,
        Component: () => <AiPlatformDashboardWidget controller={controller} />,
      },
    ];
  },
  commands: () => [
    {
      id: 'open-ai-agent-platform',
      label: 'Open Valdevra AI Agent Development Platform',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath(AI_PLATFORM_PLUGIN_ID, 'ai-platform-workspace', '/admin/ai-platform')
        ),
    },
  ],
});

export default valdevraAiPlatformPlugin;
