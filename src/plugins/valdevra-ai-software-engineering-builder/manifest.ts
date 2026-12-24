import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const AI_ENG_BUILDER_PLUGIN_ID = 'valdevra-ai-software-engineering-builder' as const;
export const AI_ENG_BUILDER_VERSION = '1.0.0' as const;
export const AI_ENG_CONTRACT_VERSION = '1.0.0' as const;

export const valdevraAiEngBuilderManifest: ValdevraPluginManifest = {
  id: AI_ENG_BUILDER_PLUGIN_ID,
  name: 'AI Software Engineering Builder',
  version: AI_ENG_BUILDER_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Factory master plugin that designs, generates, validates, packages, versions, and maintains the AI-Powered Software Engineering Master Plugin, 24 independent engineering sub-plugins, shared contracts, and project-installable Engineering Studio Theme.',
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
