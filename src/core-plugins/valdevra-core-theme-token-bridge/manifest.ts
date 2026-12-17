import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreThemeTokenBridgeManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-theme-token-bridge',
  name: 'Core Theme Token & Slot Bridge Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'WCAG contrast-ratio checker, CSS custom-variable prefix bridge, reduced-motion token sync, and mandatory theme slot verification.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Developer & Mesh',
  exclusiveDomain: 'core-theme-token-bridge',
  permissions: [
    'services:register',
    'commands:register',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
