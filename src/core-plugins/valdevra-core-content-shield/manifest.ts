import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreContentShieldManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-content-shield',
  name: 'Core Content Sanitizer & Link Guard Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Hardens saved entry HTML blocks, validates outbound HTTPS links, enforces embed host allowlists, and flags unsafe data URI payloads.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Security & Audit',
  exclusiveDomain: 'core-content-shield',
  permissions: [
    'services:register',
    'commands:register',
    'content:read',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
