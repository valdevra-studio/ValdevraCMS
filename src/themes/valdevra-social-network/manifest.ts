import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const SOCIAL_THEME_ID = 'valdevra-social-network' as const;

export const valdevraSocialNetworkManifest: ValdevraThemeManifest = {
  id: SOCIAL_THEME_ID,
  name: 'Valdevra Social Network',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Modern capability-aware social network theme designed to pair with Valdevra Social Network Master. Features Snow, Slate, and Midnight modes, responsive three-column stream, stories, direct messaging, communities, events, creator insights, and graceful fallback when modules are disabled.',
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
