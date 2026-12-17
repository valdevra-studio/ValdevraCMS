import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreCliSyncManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-cli-sync',
  name: 'Core Portable Bundle & SDK Export Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Generates validated .valdevra.json portable package stubs, enforces kebab-case folder standards, and verifies SDK bundle export readiness.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Developer & Mesh',
  exclusiveDomain: 'core-cli-sync',
  permissions: [
    'services:register',
    'commands:register',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
