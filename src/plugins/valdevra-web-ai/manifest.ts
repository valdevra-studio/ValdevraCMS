import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const WEB_AI_PLUGIN_ID = 'valdevra-web-ai' as const;
export const WEB_AI_VERSION = '1.0.0' as const;
export const WEB_AI_CORE_SERVICE_ID = 'web-ai:core' as const;
export const WEB_AI_ENGINE_SERVICE_ID = 'web-ai:engine' as const;
export const WEB_AI_COMPUTE_SERVICE_ID = 'web-ai:compute' as const;

export const valdevraWebAiManifest: ValdevraPluginManifest = {
  id: WEB_AI_PLUGIN_ID,
  name: 'Valdevra Web AI',
  version: WEB_AI_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Master Plugin for specialized local-first web development AI inside Valdevra Studio. Coordinates 45 modular contracts, CPU-first Valdevra Compute Engine (zero WebGPU), model runtime & tokenizer, 3-level ecosystem registry (Global / Master / Project), reuse decision engine, 12-step component generator, 13 specialist agents, workflows, and security/production validation.',
  permissions: [
    'routes:admin',
    'ui:menus',
    'ui:slots',
    'ui:notify',
    'commands:register',
    'services:register',
    'services:consume',
    'storage:read',
    'storage:write',
    'settings:read',
    'settings:write',
    'hooks:read',
  ],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'scrollable-tabs',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
