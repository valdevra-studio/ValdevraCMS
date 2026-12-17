import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreMediaProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-media-pro',
  name: 'Core Media Pipeline Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Enforce media alt-text accessibility, focal-point coordinates, responsive srcset format hints, and oversized asset warnings in Core SDK.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Media & Assets',
  exclusiveDomain: 'core-media-pipeline',
  permissions: [
    'services:register',
    'commands:register',
    'media:read',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
