import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraMaintenanceModeManifest: ValdevraPluginManifest = {
  id: 'valdevra-maintenance-mode',
  name: 'Maintenance & Coming Soon',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Clean maintenance mode and coming-soon splash screen for planned launches or store updates, with ETA display, contact email, safe /admin access link, and command preview.',
  permissions: [
    'ui:slots',
    'hooks:read', 'settings:read', 'settings:write',
    'commands:register',
  ],
};
