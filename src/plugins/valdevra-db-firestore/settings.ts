import { z } from '@/src/valdevra/zodCompat';
import { FIRESTORE_PROVIDER_PLUGIN_ID } from './manifest';

export const firestoreProviderSettingsSchema = z.object({
  defaultDatabaseId: z.string().min(1).max(64),
  preferEmulatorInDev: z.boolean(),
});

export type FirestoreProviderSettings = z.infer<typeof firestoreProviderSettingsSchema>;

export const firestoreProviderSettingsConfig = {
  id: FIRESTORE_PROVIDER_PLUGIN_ID,
  title: 'Firestore Provider Settings',
  description: 'Server-side defaults for Google Cloud Firestore connections registered in this project.',
  schema: firestoreProviderSettingsSchema,
  defaults: {
    defaultDatabaseId: '(default)',
    preferEmulatorInDev: false,
  },
};
