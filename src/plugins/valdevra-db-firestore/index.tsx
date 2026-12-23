import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { FIRESTORE_PROVIDER_PLUGIN_ID, valdevraDbFirestoreManifest } from './manifest';
import { firestoreProviderSettingsConfig, type FirestoreProviderSettings } from './settings';

export { FIRESTORE_PROVIDER_PLUGIN_ID, valdevraDbFirestoreManifest, firestoreProviderSettingsConfig };
export type { FirestoreProviderSettings };

/**
 * Browser-safe, self-contained Google Cloud Firestore provider plugin descriptor.
 * Network calls run strictly server-side without exposing credentials to browsers.
 */
export const valdevraDbFirestorePlugin = defineValdevraPlugin<FirestoreProviderSettings>({
  manifest: valdevraDbFirestoreManifest,
  settings: firestoreProviderSettingsConfig,
  services: (_api, ctx) => ({
    'database-provider:firestore': {
      id: FIRESTORE_PROVIDER_PLUGIN_ID,
      engineKind: 'document',
      executionMode: 'server-only',
      getDefaults: () => {
        const s = ctx.getSettings();
        return {
          defaultDatabaseId: s.defaultDatabaseId,
          preferEmulatorInDev: s.preferEmulatorInDev,
        };
      },
    },
  }),
});

export default valdevraDbFirestorePlugin;
