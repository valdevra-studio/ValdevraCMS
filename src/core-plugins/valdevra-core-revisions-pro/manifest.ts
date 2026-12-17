import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreRevisionsProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-revisions-pro',
  name: 'Core Revisions & Diff Vault Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Revision retention governance, field-level change diff summaries, tagged snapshot labels, and published-revision protection.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Governance & Content',
  exclusiveDomain: 'core-revision-vault',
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
