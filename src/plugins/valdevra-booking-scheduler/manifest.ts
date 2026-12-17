import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraBookingSchedulerManifest: ValdevraPluginManifest = {
  id: 'valdevra-booking-scheduler',
  name: 'Appointment Booking Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Client consultation and appointment scheduling widget with service types, date/time slot picker, weekend rules, instant confirmation codes, and admin agenda widget.',
  permissions: [
    'editor:blocks',
    'ui:slots',
    'ui:notify',
    'storage:read',
    'storage:write',
    'hooks:read', 'settings:read', 'settings:write',
  ],
};
