import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraAtelierSerifManifest: ValdevraThemeManifest = {
  id: 'valdevra-atelier-serif',
  name: 'Valdevra Atelier Serif',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Atelier Editorial',
  description:
    'Literary magazine layout featuring Playfair Display headings and deep forest green accents.',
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
