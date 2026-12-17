import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraAuthorBioManifest: ValdevraPluginManifest = {
  id: 'valdevra-author-bio',
  name: 'Author Spotlight Box',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Editorial Systems',
  description: 'Displays structured author attribution in the frontend.afterContent slot for published entries.',
  permissions: ['ui:slots', 'hooks:read', 'settings:read', 'settings:write'],
};
