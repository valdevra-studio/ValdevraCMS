import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const AI_ENG_MASTER_PLUGIN_ID = 'valdevra-ai-software-engineering' as const;
export const AI_ENG_MASTER_VERSION = '1.0.0' as const;
export const AI_ENG_SERVICE_ID = 'ai-engineering:core' as const;

export const valdevraAiEngMasterManifest: ValdevraPluginManifest = {
  id: AI_ENG_MASTER_PLUGIN_ID,
  name: 'AI Software Engineering Master',
  version: AI_ENG_MASTER_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Project-scoped AI software engineering runtime coordinating 24 independent engineering modules, 12 specialized agents, 10-stage executable application generation, incremental diff edits, debugging patches, security scanning, and PostgreSQL/Firestore database design. Independent of the Builder plugin.',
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
