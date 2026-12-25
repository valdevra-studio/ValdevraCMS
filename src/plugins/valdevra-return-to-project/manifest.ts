import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const RETURN_TO_PROJECT_PLUGIN_ID = 'valdevra-return-to-project';

export const valdevraReturnToProjectManifest: ValdevraPluginManifest = {
  id: RETURN_TO_PROJECT_PLUGIN_ID,
  name: 'Return to Project',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Enforces a compact top-right Return to Project Dashboard button across every frontend theme, visible strictly to users with access to the owning project dashboard, with per-theme placement, size, label, and offset settings.',
  permissions: [
    'ui:slots',
    'auth:read',
    'settings:read',
    'settings:write',
    'hooks:read',
    'services:register',
  ],
};
