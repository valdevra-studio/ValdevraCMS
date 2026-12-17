import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreSchemaArchitectManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-schema-architect',
  name: 'Core Content Schema & Relation Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Slug normalization rules, entry relation cardinality validation, required custom-field checks, and safe schema migration telemetry.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Governance & Content',
  exclusiveDomain: 'core-schema-architect',
  permissions: [
    'services:register',
    'commands:register',
    'content:read',
    'content:schema',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
