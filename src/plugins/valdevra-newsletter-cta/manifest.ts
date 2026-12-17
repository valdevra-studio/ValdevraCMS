import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraNewsletterManifest: ValdevraPluginManifest = {
  id: 'valdevra-newsletter-cta',
  name: 'Newsletter Subscription CTA',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Growth Lab',
  description: 'Registers a Newsletter CTA block and frontend.afterContent subscription capture panel.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read',
    'storage:read',
    'storage:write',
    'settings:read',
    'settings:write',
  ],
};
