import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraAnnouncementBarManifest: ValdevraPluginManifest = {
  id: 'valdevra-announcement-bar',
  name: 'Top Announcement Banner',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Extensions',
  description: 'Injects a configurable sitewide announcement bar into the frontend.header theme slot.',
  permissions: ['ui:slots', 'hooks:read', 'settings:read', 'settings:write'],
};
