import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraTocManifest: ValdevraPluginManifest = {
  id: 'valdevra-table-of-contents',
  name: 'Auto Table of Contents',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Extensions',
  description: 'Extracts heading blocks into a structured Table of Contents inside the theme sidebar slot.',
  permissions: ['ui:slots', 'hooks:read', 'settings:read', 'settings:write'],
};
