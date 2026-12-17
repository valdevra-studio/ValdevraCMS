import { defineValdevraPlugin, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreSchemaArchitectManifest } from './manifest';
import {
  coreSchemaArchitectSettingsConfig,
  type CoreSchemaArchitectSettings,
} from './settings';

export { valdevraCoreSchemaArchitectManifest, coreSchemaArchitectSettingsConfig };

export function slugifyTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `/${normalized || 'entry'}`;
}

export function validateRelationTargets(
  targetIds: readonly string[],
  knownIds: ReadonlySet<string>,
  maxAllowed: number,
  allowOrphans: boolean
): { valid: boolean; acceptedIds: string[]; rejectedOrphans: string[]; truncated: boolean } {
  const unique = Array.from(new Set(targetIds.map((x) => x.trim()).filter(Boolean)));
  const truncated = unique.length > maxAllowed;
  const bounded = unique.slice(0, Math.max(1, maxAllowed));
  const rejectedOrphans = allowOrphans
    ? []
    : bounded.filter((id) => !knownIds.has(id));
  const acceptedIds = allowOrphans
    ? bounded
    : bounded.filter((id) => knownIds.has(id));
  return {
    valid: !truncated && rejectedOrphans.length === 0,
    acceptedIds,
    rejectedOrphans,
    truncated,
  };
}

export const valdevraCoreSchemaArchitectPlugin = defineValdevraPlugin<CoreSchemaArchitectSettings>({
  manifest: valdevraCoreSchemaArchitectManifest,
  settings: coreSchemaArchitectSettingsConfig,
  services: (api, ctx) => ({
    'core:schema-architect': {
      formatSlug: (title: string) => api.security.slugify(title, { leadingSlash: true }),
      validateRelations: (targetIds: readonly string[], knownIds: ReadonlySet<string>) => {
        const s = ctx.getSettings();
        return validateRelationTargets(
          targetIds,
          knownIds,
          s.maxRelationsPerEntry,
          s.allowOrphanReferences
        );
      },
      getDisplayStyle: () => ctx.getSettings().defaultRelationDisplay,
      getMigrationMode: () => ctx.getSettings().schemaMigrationMode,
    },
  }),
  hooks: (api, ctx) => ({
    filters: [
      {
        hook: 'content:beforeSave',
        priority: 8,
        handler: (value: unknown) => {
          if (!value || typeof value !== 'object') return value;
          const s = ctx.getSettings();
          let candidate = value as ValdevraContentEntry;
          if (s.autoSlugifyFromTitle && (!candidate.slug || candidate.slug === '/') && candidate.title) {
            candidate = { ...candidate, slug: slugifyTitle(candidate.title) };
          } else if (s.enforceStrictSlugFormat && candidate.slug) {
            const clean = candidate.slug.trim().toLowerCase().replace(/\s+/g, '-');
            candidate = {
              ...candidate,
              slug: clean.startsWith('/') ? clean : `/${clean}`,
            };
          }
          if (s.validateRequiredCustomFields) {
            const schema = api.content
              .listContentTypes()
              .find((ct) => ct.id === candidate.typeId);
            if (schema) {
              const missing = schema.fields
                .filter(
                  (f) =>
                    f.required &&
                    (candidate.fields?.[f.key] === undefined ||
                      String(candidate.fields?.[f.key] ?? '').trim() === '')
                )
                .map((f) => f.key);
              if (missing.length > 0 && s.schemaMigrationMode === 'strict') {
                api.logger.warn(
                  `Schema Architect (${candidate.typeId}): missing required fields [${missing.join(', ')}] on "${candidate.title}".`
                );
              }
            }
          }
          return candidate;
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-schema-check',
      label: 'Core Schema: Validate Content Types & Custom Fields',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const types = api.content.listContentTypes();
        const entries = await api.content.query('*');
        let missingRequiredCount = 0;
        if (s.validateRequiredCustomFields) {
          for (const entry of entries) {
            const schema = types.find((t) => t.id === entry.typeId);
            if (!schema) continue;
            for (const f of schema.fields) {
              if (f.required && (entry.fields?.[f.key] === undefined || entry.fields?.[f.key] === '')) {
                missingRequiredCount += 1;
              }
            }
          }
        }
        api.ui.notify({
          title: 'Core Schema Validation Complete',
          description: `${types.length} content types checked (${s.schemaMigrationMode} mode, ${s.defaultRelationDisplay} relations). Required gaps: ${missingRequiredCount}.`,
          variant: missingRequiredCount > 0 ? 'warning' : 'success',
        });
      },
    },
  ],
});

export default valdevraCoreSchemaArchitectPlugin;
