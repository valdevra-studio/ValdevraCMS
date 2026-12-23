import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const DESIGN_SYSTEM_STUDIO_PLUGIN_ID = 'valdevra-design-system-studio' as const;

export const valdevraDesignSystemStudioManifest: ValdevraPluginManifest = {
  id: DESIGN_SYSTEM_STUDIO_PLUGIN_ID,
  name: 'Valdevra Design System Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Interactive design tokens browser, utility conflict inspector, and typed variant builder powered by native Valdevra Classes, Styles, Variants, and Icons.',
  permissions: ['routes:admin', 'ui:menus', 'ui:notify', 'commands:register', 'settings:read', 'settings:write', 'hooks:read'],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'none',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
