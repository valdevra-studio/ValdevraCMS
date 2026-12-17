import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreRbacAuditProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-rbac-audit-pro',
  name: 'Core RBAC & Permission Guard Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Audits role permission matrices for wildcard privilege sprawl, enforces viewer read-only safety, and reports custom role posture.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Security & Audit',
  exclusiveDomain: 'core-rbac-guard',
  permissions: [
    'services:register',
    'commands:register',
    'auth:read',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
