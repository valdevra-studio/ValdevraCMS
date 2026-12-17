import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraContactLeadsManifest: ValdevraPluginManifest = {
  id: 'valdevra-contact-leads',
  name: 'Contact & Lead Form Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Interactive business contact form and lead capture suite with topic routing, honeypot spam guard, consent checkbox, inline block, and persistent admin inbox widget.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
