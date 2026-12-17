import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraAnalyticsManifest: ValdevraPluginManifest = {
  id: 'valdevra-analytics-widget',
  name: 'Valdevra Analytics Widget',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Valdevra Extensions',
  description:
    'Tracks public site visits via frontend:routeChanged hooks and injects a traffic widget into admin.dashboard.widgets.',
  permissions: [
    'ui:slots',
    'hooks:read',
    'storage:read',
    'storage:write',
    'commands:register',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
