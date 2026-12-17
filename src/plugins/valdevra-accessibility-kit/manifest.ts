import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraAccessibilityKitManifest: ValdevraPluginManifest = {
  id: 'valdevra-accessibility-kit',
  name: 'Accessibility Toolbar Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Visitor accessibility toolbar offering live font-size scaling, high-contrast boost, underlined links, and relaxed line-height controls saved across visits via SDK storage.',
  permissions: [
    'ui:slots',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
