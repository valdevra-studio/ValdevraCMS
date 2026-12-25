import React from 'react';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import { resolveScopedPluginPath } from '@/src/valdevra/navigationScope';
import {
  AI_ENG_BUILDER_PLUGIN_ID,
  AI_ENG_BUILDER_VERSION,
  AI_ENG_CONTRACT_VERSION,
  valdevraAiEngBuilderManifest,
} from './manifest';
import {
  AI_ENG_BUILDER_DEFAULTS,
  aiEngBuilderSettingsConfig,
  type AiEngBuilderSettings,
} from './settings';
import { AiEngBuilderController } from './core/builderController';
import {
  BuilderDashboardWidget,
  BuilderWorkspace,
} from './components/BuilderWorkspace';

export {
  AI_ENG_BUILDER_PLUGIN_ID,
  AI_ENG_BUILDER_VERSION,
  AI_ENG_CONTRACT_VERSION,
  AI_ENG_BUILDER_DEFAULTS,
  valdevraAiEngBuilderManifest,
  aiEngBuilderSettingsConfig,
  AiEngBuilderController,
};
export { BUILDER_SUB_PLUGIN_BLUEPRINTS } from './core/contracts';
export type { AiEngBuilderSettings };

const controllerMap = new WeakMap<object, AiEngBuilderController>();

function resolveController(
  api: ValdevraPluginAPI,
  getSettings: () => AiEngBuilderSettings
): AiEngBuilderController {
  let ctrl = controllerMap.get(api);
  if (!ctrl) {
    ctrl = new AiEngBuilderController(api, getSettings);
    controllerMap.set(api, ctrl);
  }
  return ctrl;
}

export const valdevraAiEngBuilderPlugin = defineValdevraPlugin<AiEngBuilderSettings>({
  manifest: valdevraAiEngBuilderManifest,
  settings: aiEngBuilderSettingsConfig,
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
    'ai-eng-builder:core': resolveController(api, ctx.getSettings),
  }),
  adminRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'ai-eng-builder-workspace',
        path: '/admin/ai-engineering-builder',
        title: 'AI Engineering Builder',
        priority: 10,
        Component: () => <BuilderWorkspace controller={controller} />,
      },
    ];
  },
  adminMenus: [
    {
      id: 'ai-engineering-builder',
      label: 'AI Eng Builder',
      path: '/admin/ai-engineering-builder',
      group: 'Extensions',
      icon: 'Boxes',
      order: 13,
    },
  ],
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'admin.dashboard.widgets',
        priority: 10,
        Component: () => <BuilderDashboardWidget controller={controller} />,
      },
    ];
  },
  commands: () => [
    {
      id: 'open-ai-eng-builder',
      label: 'Open AI Software Engineering Builder',
      group: 'Extensions',
      action: () =>
        navigateValdevra(
          resolveScopedPluginPath(AI_ENG_BUILDER_PLUGIN_ID, 'ai-eng-builder-workspace', '/admin/ai-engineering-builder')
        ),
    },
    {
      id: 'preview-ai-eng-theme',
      label: 'Preview AI Software Engineering Studio Theme',
      group: 'Extensions',
      action: () => navigateValdevra('/?previewTheme=valdevra-ai-software-engineering-theme'),
    },
  ],
});

export default valdevraAiEngBuilderPlugin;
