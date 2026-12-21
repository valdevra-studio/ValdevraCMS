import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraCineReviewManifest: ValdevraThemeManifest = {
  id: 'valdevra-cine-review',
  name: 'Valdevra CineReview Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Cinematic movie, game & product affiliate review store theme with 6 switchable layouts, 10 review niche presets, animated SVG circle gradient scores, animated line rating bars, multi-platform social video player (YouTube, Vimeo, Facebook, TikTok, Dailymotion, Twitch), flexible video/review placement, and gradient affiliate buttons.',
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
