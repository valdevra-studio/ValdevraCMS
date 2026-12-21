import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraEditorialProManifest: ValdevraThemeManifest = {
  id: 'valdevra-editorial-pro',
  name: 'Valdevra Editorial Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Flagship Swiss-editorial publication theme built strictly on @cmsvaldevra/sdk with Paper, Gallery, and Ink palette modes, configurable monograph layouts, reading progress, drop caps, and full 6-slot extensibility.',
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
