import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const MOTION_STUDIO_PLUGIN_ID = 'valdevra-motion-studio' as const;

export const valdevraMotionStudioManifest: ValdevraPluginManifest = {
  id: MOTION_STUDIO_PLUGIN_ID,
  name: 'Valdevra Motion Studio',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Interactive easing/spring curve visualizer, Web Animations preview stage, stagger scheduler, reduced-motion tester, and CSS @keyframes exporter powered by native Valdevra Motion.',
  permissions: ['routes:admin', 'ui:menus', 'commands:register', 'settings:read', 'settings:write', 'hooks:read'],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'none',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
