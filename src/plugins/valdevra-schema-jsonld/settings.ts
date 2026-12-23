import { z } from '@/src/valdevra/zodCompat';
import { valdevraSchemaJsonLdManifest } from './manifest';

export const schemaJsonLdSettingsSchema = z.object({
  organizationName: z.string().min(1).max(100),
  publisherUrl: z.string().min(1).max(160),
  enableArticleSchema: z.boolean(),
});

export type SchemaJsonLdSettings = z.infer<typeof schemaJsonLdSettingsSchema>;

export const schemaJsonLdSettingsDefaults: SchemaJsonLdSettings = {
  organizationName: 'Valdevra Publishing',
  publisherUrl: 'https://valdevracms.local',
  enableArticleSchema: true,
};

export const schemaJsonLdSettingsConfig = {
  id: valdevraSchemaJsonLdManifest.id,
  title: 'JSON-LD Schema Configuration',
  description: 'Configure Schema.org publisher metadata.',
  schema: schemaJsonLdSettingsSchema,
  defaults: schemaJsonLdSettingsDefaults,
};
