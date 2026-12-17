import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreRateShieldManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-rate-shield',
  name: 'Core Rate Limiter & Flood Guard Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Sliding-window rate limiter buckets, publish-burst dampening, duplicate save debouncing, and cooldown telemetry inside Core SDK.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Security & Audit',
  exclusiveDomain: 'core-rate-shield',
  permissions: [
    'services:register',
    'commands:register',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
