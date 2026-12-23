import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const ICON_STUDIO_PLUGIN_ID = 'valdevra-icon-studio' as const;

export const valdevraIconStudioManifest: ValdevraPluginManifest = {
  id: ICON_STUDIO_PLUGIN_ID,
  name: 'Valdevra Icon Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Searchable SVG icon browser, stroke/color customizer, custom icon registration with sanitization, duplicate detector, and JSX/SVG exporter powered by native Valdevra Icons.',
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
