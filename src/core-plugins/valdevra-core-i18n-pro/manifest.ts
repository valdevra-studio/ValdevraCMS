import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreI18nProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-i18n-pro',
  name: 'Core i18n & Locale Matrix Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Multi-locale fallback chain resolver, RTL layout direction matrix, localized slug rules, and missing-translation auditor for Core SDK.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Localization & Multi-Site',
  exclusiveDomain: 'core-i18n-matrix',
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
