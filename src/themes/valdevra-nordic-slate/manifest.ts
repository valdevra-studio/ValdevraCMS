import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraNordicSlateManifest: ValdevraThemeManifest = {
  id: 'valdevra-nordic-slate',
  name: 'Valdevra Nordic Slate',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Nordic Digital Press',
  description:
    'Cool slate documentation and SaaS engineering journal theme with crisp cobalt accents.',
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
