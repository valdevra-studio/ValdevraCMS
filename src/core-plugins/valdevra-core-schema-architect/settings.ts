import { z } from '@/src/valdevra/zodCompat';
import { valdevraCoreSchemaArchitectManifest } from './manifest';

export const coreSchemaArchitectSettingsSchema = z.object({
  enforceStrictSlugFormat: z.boolean(),
  autoSlugifyFromTitle: z.boolean(),
  maxRelationsPerEntry: z.number().int().min(1).max(30),
  allowOrphanReferences: z.boolean(),
  validateRequiredCustomFields: z.boolean(),
  defaultRelationDisplay: z.enum(['badge', 'card', 'compact']),
  schemaMigrationMode: z.enum(['safe', 'strict']),
});

export type CoreSchemaArchitectSettings = z.infer<typeof coreSchemaArchitectSettingsSchema>;

export const coreSchemaArchitectSettingsDefaults: CoreSchemaArchitectSettings = {
  enforceStrictSlugFormat: true,
  autoSlugifyFromTitle: true,
  maxRelationsPerEntry: 12,
  allowOrphanReferences: false,
  validateRequiredCustomFields: true,
  defaultRelationDisplay: 'card',
  schemaMigrationMode: 'safe',
};

export const coreSchemaArchitectSettingsConfig = {
  id: valdevraCoreSchemaArchitectManifest.id,
  title: 'Core Schema & Relation Settings',
  description:
    'Configure strict slug rules, entry relation caps, orphan reference validation, and schema migration checks.',
  schema: coreSchemaArchitectSettingsSchema,
  defaults: coreSchemaArchitectSettingsDefaults,
};
