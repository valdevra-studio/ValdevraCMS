import React from 'react';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import {
  AI_ENG_MASTER_PLUGIN_ID,
  AI_ENG_MASTER_VERSION,
  AI_ENG_SERVICE_ID,
  valdevraAiEngMasterManifest,
} from './manifest';
import {
  AI_ENG_MASTER_DEFAULTS,
  aiEngMasterSettingsConfig,
  type AiEngMasterSettings,
} from './settings';
import { AiEngMasterController } from './core/engineeringController';
import {
  EngineeringDashboardWidget,
  EngineeringMasterWorkspace,
} from './components/EngineeringMasterWorkspace';

export {
  AI_ENG_MASTER_PLUGIN_ID,
  AI_ENG_MASTER_VERSION,
  AI_ENG_SERVICE_ID,
  AI_ENG_MASTER_DEFAULTS,
  valdevraAiEngMasterManifest,
  aiEngMasterSettingsConfig,
  AiEngMasterController,
};
export { ENGINEERING_MODULES_CATALOG, ENGINEERING_AGENTS_CATALOG } from './modules/catalog';
export type { AiEngMasterSettings };

const controllerMap = new WeakMap<object, AiEngMasterController>();

function resolveController(
  api: ValdevraPluginAPI,
  getSettings: () => AiEngMasterSettings
): AiEngMasterController {
  let ctrl = controllerMap.get(api);
  if (!ctrl) {
    ctrl = new AiEngMasterController(api, getSettings);
    controllerMap.set(api, ctrl);
  }
  return ctrl;
}

export const valdevraAiEngMasterPlugin = defineValdevraPlugin<AiEngMasterSettings>({
  manifest: valdevraAiEngMasterManifest,
  settings: aiEngMasterSettingsConfig,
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
    [AI_ENG_SERVICE_ID]: resolveController(api, ctx.getSettings),
  }),
  adminRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'ai-eng-master-workspace',
        path: '/admin/ai-engineering',
        title: 'AI Software Engineering',
        priority: 10,
        Component: () => <EngineeringMasterWorkspace controller={controller} />,
      },
    ];
  },
  adminMenus: [
    {
      id: 'ai-software-engineering',
      label: 'AI Engineering',
      path: '/admin/ai-engineering',
      group: 'Extensions',
      icon: 'Code2',
      order: 14,
    },
  ],
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'admin.dashboard.widgets',
        priority: 11,
        Component: () => <EngineeringDashboardWidget controller={controller} />,
      },
    ];
  },
  commands: () => [
    {
      id: 'open-ai-eng-master',
      label: 'Open AI Software Engineering Master',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath(AI_ENG_MASTER_PLUGIN_ID, 'ai-eng-master-workspace', '/admin/ai-engineering')
        ),
    },
  ],
});

export default valdevraAiEngMasterPlugin;
