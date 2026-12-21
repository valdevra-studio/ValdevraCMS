import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraCoreThemeManifest: ValdevraThemeManifest = {
  id: 'valdevra-core-theme',
  name: 'Valdevra Core Fallback',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Pro Core',
  description: 'Guaranteed safe-mode and missing-template fallback theme.',
  supports: {
    darkMode: false,
    menus: ['primary', 'footer'],
    widgetAreas: [...MANDATORY_THEME_SLOTS],
  },
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'drawer',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
