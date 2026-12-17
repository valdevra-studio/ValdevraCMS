import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraLiveSupportManifest: ValdevraPluginManifest = {
  id: 'valdevra-live-support',
  name: 'Live Chat & Support Widget',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Floating customer support chat bubble with quick answers, direct Email/Phone/WhatsApp handoff links, instant ticket composer, inline help card block, and admin queue widget.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
    'commands:register',
  ],
};
