import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraMidnightInkManifest: ValdevraThemeManifest = {
  id: 'valdevra-midnight-ink',
  name: 'Valdevra Midnight Ink',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description: 'Deep indigo dark-mode theme with warm amber highlights for technical publications.',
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
