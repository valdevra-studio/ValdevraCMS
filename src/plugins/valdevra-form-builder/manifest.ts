import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const FORM_BUILDER_PLUGIN_ID = 'valdevra-form-builder' as const;

export const valdevraFormBuilderManifest: ValdevraPluginManifest = {
  id: FORM_BUILDER_PLUGIN_ID,
  name: 'Valdevra Form Builder',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Visual form schema builder with live validation, JSON Schema export, and submission tracking powered by native Valdevra Schema.',
  permissions: ['routes:admin', 'ui:menus', 'ui:notify', 'commands:register', 'storage:read', 'storage:write', 'settings:read', 'settings:write', 'hooks:read'],
  responsive: {
    supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
    fluidLayout: true,
    mobileNavigation: 'none',
    touchFriendly: true,
    containerQueries: true,
    minViewportPx: 320,
  },
};
