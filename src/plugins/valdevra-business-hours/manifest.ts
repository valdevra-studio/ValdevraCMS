import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraBusinessHoursManifest: ValdevraPluginManifest = {
  id: 'valdevra-business-hours',
  name: 'Locations & Business Hours',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Company headquarters and showroom contact card with live Open/Closed status evaluation, weekly operating schedule, copy-address action, inline block, and sidebar/footer slots.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
