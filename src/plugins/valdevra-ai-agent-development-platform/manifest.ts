import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const AI_PLATFORM_PLUGIN_ID = 'valdevra-ai-agent-development-platform' as const;
export const AI_PLATFORM_VERSION = '1.0.0' as const;

export const valdevraAiPlatformManifest: ValdevraPluginManifest = {
  id: AI_PLATFORM_PLUGIN_ID,
  name: 'Valdevra AI Agent Development Platform',
  version: AI_PLATFORM_VERSION,
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Complete AI agent engineering, orchestration, automation, and deployment platform for ValdevraCMS.',
  permissions: [
    'routes:admin',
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
  ],
};
