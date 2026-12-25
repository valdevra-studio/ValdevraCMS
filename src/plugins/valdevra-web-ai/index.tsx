import React from 'react';
import {
  defineValdevraPlugin,
  navigateValdevra,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import {
  WebAiDashboardWidget,
  WebAiWorkspace,
} from './components/WebAiWorkspace';
import { WebAiController } from './core/webAiController';
import {
  valdevraWebAiManifest,
  WEB_AI_COMPUTE_SERVICE_ID,
  WEB_AI_CORE_SERVICE_ID,
  WEB_AI_ENGINE_SERVICE_ID,
  WEB_AI_PLUGIN_ID,
  WEB_AI_VERSION,
} from './manifest';
import {
  WEB_AI_DEFAULTS,
  webAiSettingsConfig,
  type WebAiSettings,
} from './settings';

export {
  WEB_AI_PLUGIN_ID,
  WEB_AI_VERSION,
  WEB_AI_CORE_SERVICE_ID,
  WEB_AI_ENGINE_SERVICE_ID,
  WEB_AI_COMPUTE_SERVICE_ID,
  WEB_AI_DEFAULTS,
  valdevraWebAiManifest,
  webAiSettingsConfig,
  WebAiController,
};
export { WEB_AI_LOGICAL_MODULES } from './core/modulesCatalog';
export { VERIFIED_ECOSYSTEM_PLUGINS } from './core/ecosystemRegistry';
export type { WebAiSettings };

export const catalogMeta = {
  category: 'AI Development',
  tags: [
    'master-plugin',
    'web-ai',
    'compute-engine',
    'cpu-native',
    'ecosystem-registry',
    'component-generator',
    'project-isolation',
  ],
};

const controllerMap = new WeakMap<object, WebAiController>();

function resolveController(
  api: ValdevraPluginAPI,
  getSettings: () => WebAiSettings
): WebAiController {
  let ctrl = controllerMap.get(api);
  if (!ctrl) {
    ctrl = new WebAiController(api, getSettings);
    controllerMap.set(api, ctrl);
  }
  return ctrl;
}

export const valdevraWebAiPlugin = defineValdevraPlugin<WebAiSettings>({
  manifest: valdevraWebAiManifest,
  settings: webAiSettingsConfig,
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
  services: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return {
      [WEB_AI_CORE_SERVICE_ID]: controller,
      [WEB_AI_ENGINE_SERVICE_ID]: controller.engine,
      [WEB_AI_COMPUTE_SERVICE_ID]: controller.compute,
    };
  },
  adminRoutes: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        id: 'web-ai-workspace',
        path: '/admin/web-ai',
        title: 'Valdevra Web AI',
        priority: 8,
        Component: () => <WebAiWorkspace controller={controller} />,
      },
    ];
  },
  adminMenus: [
    {
      id: 'valdevra-web-ai-menu',
      label: 'Valdevra Web AI',
      path: '/admin/web-ai',
      group: 'Extensions',
      icon: 'Cpu',
      order: 12,
    },
  ],
  slots: (api, ctx) => {
    const controller = resolveController(api, ctx.getSettings);
    return [
      {
        slotName: 'admin.dashboard.widgets',
        priority: 9,
        Component: () => <WebAiDashboardWidget controller={controller} />,
      },
    ];
  },
  commands: () => [
    {
      id: 'valdevra-web-ai:open',
      label: 'Open Valdevra Web AI',
      group: 'Extensions',
      action: () => {
        const match =
          typeof window !== 'undefined'
            ? window.location.pathname.match(/^\/admin\/projects\/([^/]+)/)
            : null;
        const target =
          match && match[1] !== 'new'
            ? `/admin/projects/${match[1]}/ext/${WEB_AI_PLUGIN_ID}/web-ai-workspace`
            : '/admin/web-ai';
        navigateValdevra(target);
      },
    },
  ],
});

export default valdevraWebAiPlugin;
