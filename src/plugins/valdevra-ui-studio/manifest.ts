import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const UI_STUDIO_PLUGIN_ID = 'valdevra-ui-studio' as const;

export const valdevraUiStudioManifest: ValdevraPluginManifest = {
  id: UI_STUDIO_PLUGIN_ID,
  name: 'Valdevra UI Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Interactive component catalog, variant playground, responsive preview, and live class inspector powered by native Valdevra Runtime, DOM, Classes, Styles, and Variants.',
  permissions: ['routes:admin', 'ui:menus', 'ui:notify', 'commands:register', 'settings:read', 'settings:write', 'hooks:read'],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'none',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
