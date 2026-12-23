import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const STATE_INSPECTOR_PLUGIN_ID = 'valdevra-state-inspector' as const;

export const valdevraStateInspectorManifest: ValdevraPluginManifest = {
  id: STATE_INSPECTOR_PLUGIN_ID,
  name: 'Valdevra State Inspector',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Live store browser, redacted state tree inspector, action history, snapshot diffing, and undo/redo controls powered by native Valdevra Store.',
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
