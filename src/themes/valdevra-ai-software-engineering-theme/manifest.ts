import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const AI_ENG_THEME_ID = 'valdevra-ai-software-engineering-theme' as const;

export const valdevraAiEngThemeManifest: ValdevraThemeManifest = {
  id: AI_ENG_THEME_ID,
  name: 'AI Software Engineering Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Project-installable AI-powered software engineering studio theme. Transforms an individual Valdevra Studio project into a complete development environment with 14 specialized workspaces, capability-gated integration with ai-engineering:core, and uninstall artifact preservation.',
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
