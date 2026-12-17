import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraSeoProManifest: ValdevraPluginManifest = {
  id: 'valdevra-seo-pro',
  name: 'Valdevra SEO Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Extensions',
  description:
    'Adds an SEO Admin Audit suite, live editor.sidebar SEO analyzer, frontend:renderMeta filter, and seo:analyze service.',
  permissions: [
    'routes:admin',
    'ui:menus',
    'ui:slots',
    'commands:register',
    'services:register',
    'services:consume',
    'hooks:read',
    'content:read',
    'settings:read',
    'settings:write',
  ],
};
