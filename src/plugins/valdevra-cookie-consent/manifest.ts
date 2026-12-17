import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCookieConsentManifest: ValdevraPluginManifest = {
  id: 'valdevra-cookie-consent',
  name: 'Cookie & GDPR Consent Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'GDPR-ready cookie consent banner and granular privacy preference manager with Essential, Preferences, Statistics, and Marketing toggles stored cleanly via SDK storage.',
  permissions: [
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
