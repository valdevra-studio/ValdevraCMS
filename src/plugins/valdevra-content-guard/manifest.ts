import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraContentGuardManifest: ValdevraPluginManifest = {
  id: 'valdevra-content-guard',
  name: 'Editorial Content Guardrails',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Governance',
  description: 'Registers a Callout Notice block and content:beforeSave editorial quality hooks.',
  permissions: ['editor:blocks', 'content:read', 'hooks:read', 'ui:notify', 'settings:read', 'settings:write'],
};
