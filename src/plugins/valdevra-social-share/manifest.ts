import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraSocialShareManifest: ValdevraPluginManifest = {
  id: 'valdevra-social-share',
  name: 'Social Share Toolbar',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Growth Lab',
  description: 'Adds clean share & copy-link actions below published articles via frontend.afterContent.',
  permissions: ['ui:slots', 'ui:notify', 'hooks:read', 'settings:read', 'settings:write'],
};
