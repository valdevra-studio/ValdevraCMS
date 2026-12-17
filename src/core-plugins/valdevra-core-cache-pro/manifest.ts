import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreCacheProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-cache-pro',
  name: 'Core Smart Cache & Preloader Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Scoped cache prewarming for published entries, smart invalidation on content save or theme switch, and hit-ratio telemetry.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Performance & Cache',
  exclusiveDomain: 'core-cache-driver',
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
