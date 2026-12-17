import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreWorkflowStagesManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-workflow-stages',
  name: 'Core Editorial Workflow & Approval Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Editorial stage progression guardrails, minimum publish word-count checks, reviewer assignment defaults, and archived edit locking.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Governance & Content',
  exclusiveDomain: 'core-workflow-stages',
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
