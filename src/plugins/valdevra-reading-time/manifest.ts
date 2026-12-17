import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraReadingTimeManifest: ValdevraPluginManifest = {
  id: 'valdevra-reading-time',
  name: 'Reading Time & Word Counter',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Extensions',
  description:
    'Calculates estimated reading duration and word counts in the editor toolbar and frontend articles.',
  permissions: ['ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
};
