import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraStoreProManifest: ValdevraThemeManifest = {
  id: 'valdevra-store-pro',
  name: 'StoreValdevra Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Flagship online storefront & reviewed-product theme featuring 5 display layouts including movie-style vertical posters, gradient circular rating notes, live cart integration, 3 surface modes, recommended catalog plugin stack, and 1-click demo setup.',
  supports: {
    darkMode: true,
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
