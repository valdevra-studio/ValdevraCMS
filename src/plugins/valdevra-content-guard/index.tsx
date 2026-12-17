import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraContentGuardManifest } from './manifest';
import { contentGuardSettingsConfig, type ContentGuardSettings } from './settings';
import { CalloutEditor, createCalloutRender } from './components/CalloutBlocks';

export { valdevraContentGuardManifest, contentGuardSettingsConfig };

export const valdevraContentGuardPlugin = defineValdevraPlugin<ContentGuardSettings>({
  manifest: valdevraContentGuardManifest,
  settings: contentGuardSettingsConfig,
  blocks: (_api, ctx) => [
    {
      type: 'callout-notice',
      label: 'Callout Notice',
      category: 'plugin',
      description: 'Sanitized editorial disclosure box',
      defaultData: { body: 'Editorial disclosure or update note.' },
      EditorComponent: CalloutEditor,
      RenderComponent: createCalloutRender(() => ctx.getSettings().calloutLabel),
    },
  ],
  hooks: (api, ctx) => ({
    filters: [
      {
        hook: 'content:beforeSave',
        priority: 15,
        handler: async (rawEntry) => {
          const cfg = ctx.getSettings();
          let entry = rawEntry as {
            id: string;
            typeId: string;
            title: string;
            status: string;
            fields?: Record<string, unknown>;
          };

          if (cfg.enforceUniqueHeadline && entry.title) {
            const existing = await api.content.query(entry.typeId);
            const normalizedTitle = entry.title.trim().toLowerCase();
            const conflict = existing.find(
              (other) =>
                other.id !== entry.id &&
                other.title.trim().toLowerCase() === normalizedTitle &&
                !normalizedTitle.startsWith('untitled ')
            );
            if (conflict) {
              api.ui.notify({
                title: 'Guardrail: Duplicate headline detected',
                description: `"${entry.title}" matches an existing entry.`,
                variant: 'warning',
              });
            }
          }

          if (cfg.requireExcerptOnPublish && entry.status === 'published') {
            const excerpt =
              typeof entry.fields?.excerpt === 'string' ? entry.fields.excerpt.trim() : '';
            if (!excerpt) {
              api.ui.notify({
                title: 'Guardrail: Held as Draft',
                description: 'Add an excerpt before publishing this entry.',
                variant: 'warning',
              });
              entry = { ...entry, status: 'draft' };
            }
          }

          return entry;
        },
      },
    ],
  }),
});

export default valdevraContentGuardPlugin;
