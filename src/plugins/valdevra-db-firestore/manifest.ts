import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const FIRESTORE_PROVIDER_PLUGIN_ID = 'valdevra-db-firestore' as const;

export const valdevraDbFirestoreManifest: ValdevraPluginManifest = {
  id: FIRESTORE_PROVIDER_PLUGIN_ID,
  name: 'Google Cloud Firestore Provider',
  version: '1.0.0',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description:
    'Official independent Google Cloud Firestore provider plugin for MULTI-DATABASE. Connects server-side via Firestore REST v1 or local emulator without exposing credentials to browsers.',
  dependencies: {
    'valdevra-multi-database': '^1.0.0',
  },
  permissions: ['services:register', 'services:consume', 'settings:read', 'settings:write', 'hooks:read'],
};
