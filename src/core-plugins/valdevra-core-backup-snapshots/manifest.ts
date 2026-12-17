import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const valdevraCoreBackupSnapshotsManifest: ValdevraPluginManifest = {
  id: 'valdevra-core-backup-snapshots',
  name: 'Core Snapshot & Migration Engine Pro',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'ValdevraCMS Core Pro',
  description:
    'Capture lightweight portable checkpoints inside isolated plugin storage with bounded checkpoint history and JSON footprint sizing.',
  isCoreSdkPlugin: true,
  coreSubsystem: 'Performance & Cache',
  exclusiveDomain: 'core-snapshot-engine',
  permissions: [
    'services:register',
    'commands:register',
    'content:read',
    'media:read',
    'storage:read',
    'storage:write',
    'hooks:read',
    'ui:notify',
    'settings:read',
    'settings:write',
  ],
};
