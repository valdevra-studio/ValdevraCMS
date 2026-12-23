import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const LOADING_PAGE_PLUGIN_ID = 'valdevra-loading-page' as const;

export const valdevraLoadingPageManifest: ValdevraPluginManifest = {
  id: LOADING_PAGE_PLUGIN_ID,
  name: 'Loading Page',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Native loading page and spinner manager with a small matte transparent spinning circle by default, 8 circular spinner styles, complete page/message/timing settings, and zero-loader deactivation.',
  permissions: [
    'routes:admin',
    'ui:menus',
    'commands:register',
    'settings:read',
    'settings:write',
    'hooks:read',
  ],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'none',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
