import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const SOCIAL_MASTER_PLUGIN_ID = 'valdevra-social-master' as const;
export const SOCIAL_MASTER_VERSION = '1.0.0' as const;

export const valdevraSocialMasterManifest: ValdevraPluginManifest = {
  id: SOCIAL_MASTER_PLUGIN_ID,
  name: 'Valdevra Social Network Master',
  version: SOCIAL_MASTER_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Modular social network orchestration plugin coordinating 22 independent specialist modules, capability and component registries, 10 configurable network presets, a resumable setup wizard, privacy-aware feeds, messaging, communities, events, and moderation.',
  permissions: [
    'routes:admin',
    'routes:public',
    'ui:menus',
    'ui:slots',
    'ui:notify',
    'commands:register',
    'services:register',
    'services:consume',
    'storage:read',
    'storage:write',
    'settings:read',
    'settings:write',
    'content:read',
    'auth:read',
    'hooks:read',
    'hooks:write',
  ],
};
