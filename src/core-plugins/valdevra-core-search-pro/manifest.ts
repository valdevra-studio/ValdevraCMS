import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreSearchProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-search-pro',
  name: 'Core Full-Text Search Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Weighted local full-text search index across titles, excerpts, and content blocks using scoped Core SDK cache with zero external search backends.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Search & Indexing',
  exclusiveDomain: 'core-search-index',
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
