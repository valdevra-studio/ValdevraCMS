import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraVermilionPressManifest: ValdevraThemeManifest = {
  id: 'valdevra-vermilion-press',
  name: 'Valdevra Vermilion Press',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Broadsheet Works',
  description:
    'Crisp off-white broadsheet publication layout with authoritative serif headers and crimson rules.',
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
