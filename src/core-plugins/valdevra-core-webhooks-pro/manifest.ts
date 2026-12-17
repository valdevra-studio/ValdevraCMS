import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreWebhooksProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-webhooks-pro',
  name: 'Core Webhook Signer & Event Bus Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Web Crypto HMAC-SHA256 payload envelope builder, replay-window tuning, and local signed event queue for Core SDK lifecycle events.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Developer & Mesh',
  exclusiveDomain: 'core-webhook-bus',
  permissions: [
    'services:register',
    'commands:register',
    'storage:read',
    'storage:write',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
