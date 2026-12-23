import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const DEVTOOLS_PLUGIN_ID = 'valdevra-developer-tools' as const;

export const valdevraDeveloperToolsManifest: ValdevraPluginManifest = {
  id: DEVTOOLS_PLUGIN_ID,
  name: 'Valdevra Developer Tools',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Unified diagnostics console inspecting all nine native Valdevra modules, plugin runtime health, component tree, warnings, and dependency migration status.',
  permissions: ['routes:admin', 'ui:menus', 'commands:register', 'settings:read', 'settings:write', 'hooks:read'],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'none',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
