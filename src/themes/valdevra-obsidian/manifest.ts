import {
  API_VERSION,
  MANDATORY_THEME_SLOTS,
  type ValdevraThemeManifest,
} from '@cmsvaldevra/sdk';

export const valdevraObsidianManifest: ValdevraThemeManifest = {
  id: 'valdevra-obsidian',
  name: 'Valdevra Obsidian Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description: 'High-contrast dark studio theme with Manrope typography and tabular monospace accents.',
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
