import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraTeamDirectoryManifest: ValdevraPluginManifest = {
  id: 'valdevra-team-directory',
  name: 'Team & Department Directory',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Company leadership and department roster grid with role titles, filterable divisions, monogram avatars, direct email links, and an inline editor block.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
