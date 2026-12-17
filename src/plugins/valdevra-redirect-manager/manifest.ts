import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraRedirectManagerManifest: ValdevraPluginManifest = {
  id: 'valdevra-redirect-manager',
  name: 'URL Redirect Manager Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Manage 301 and 302 URL redirect rules for retired products and campaign shortlinks with hit tracking, query preservation, admin dashboard editor, and safe /admin protection.',
  permissions: [
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
