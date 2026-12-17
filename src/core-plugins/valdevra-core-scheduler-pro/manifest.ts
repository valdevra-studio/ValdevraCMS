import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreSchedulerProManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-scheduler-pro',
  name: 'Core Scheduler & Job Queue Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Managed publishing queue inspection, bounded async job concurrency tuning, overdue scheduled-post sweeps, and queue telemetry.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Scheduling & Jobs',
  exclusiveDomain: 'core-scheduler-queue',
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
