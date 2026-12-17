import { defineValdevraPlugin, type ValdevraContentEntry } from '@cmsvaldevra/sdk';
import { valdevraCoreRevisionsProManifest } from './manifest';
import { coreRevisionsProSettingsConfig, type CoreRevisionsProSettings } from './settings';

export { valdevraCoreRevisionsProManifest, coreRevisionsProSettingsConfig };

export function computeFieldDiffSummary(
  prevFields: Record<string, unknown>,
  nextFields: Record<string, unknown>
): string[] {
  const keys = Array.from(new Set([...Object.keys(prevFields), ...Object.keys(nextFields)]));
  const changed: string[] = [];
  for (const key of keys) {
    if (JSON.stringify(prevFields[key]) !== JSON.stringify(nextFields[key])) {
      changed.push(key);
    }
  }
  return changed.sort();
}

export function formatSnapshotTag(prefix: string, version: number): string {
  const cleanPrefix = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'rev';
  return `${cleanPrefix}-v${Math.max(1, Math.floor(version))}`;
}

export const valdevraCoreRevisionsProPlugin = defineValdevraPlugin<CoreRevisionsProSettings>({
  manifest: valdevraCoreRevisionsProManifest,
  settings: coreRevisionsProSettingsConfig,
  services: (_api, ctx) => ({
    'core:revisions-vault': {
      diffFields: (prevFields: Record<string, unknown>, nextFields: Record<string, unknown>) =>
        ctx.getSettings().trackFieldLevelDiffs ? computeFieldDiffSummary(prevFields, nextFields) : [],
      formatTag: (version: number) => formatSnapshotTag(ctx.getSettings().snapshotTagPrefix, version),
      getRetentionPolicy: () => {
        const s = ctx.getSettings();
        return {
          autoPrune: s.autoPruneBeyondLimit,
          maxRetained: s.retainedRevisionsCap,
          protectPublished: s.protectPublishedSnapshots,
          requirePublishNote: s.requireNoteOnPublish,
          snapshotTagPrefix: s.snapshotTagPrefix,
        };
      },
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'content:afterSave',
        priority: 15,
        handler: (payload: unknown) => {
          const entry = payload as ValdevraContentEntry | undefined;
          if (!entry) return;
          const s = ctx.getSettings();
          const revCount = entry.revisions?.length ?? 0;
          if (revCount > s.warnWhenUnsavedRevisionsExceed) {
            api.logger.warn(
              `Entry "${entry.title}" reached ${revCount} revisions (threshold ${s.warnWhenUnsavedRevisionsExceed}).`
            );
          }
          if (s.trackFieldLevelDiffs && revCount >= 2) {
            const latest = entry.revisions[0];
            const prev = entry.revisions[1];
            if (latest && prev) {
              const changed = computeFieldDiffSummary(prev.fields ?? {}, latest.fields ?? {});
              if (changed.length > 0) {
                api.logger.info(
                  `${formatSnapshotTag(s.snapshotTagPrefix, latest.version)} modified fields: ${changed.join(', ')}`
                );
              }
            }
          }
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-revisions-audit',
      label: 'Core Revisions: Inspect Entry Revision Depth',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const entries = await api.content.query('*');
        const heavy = entries.filter(
          (e) => (e.revisions?.length ?? 0) > s.warnWhenUnsavedRevisionsExceed
        );
        const totalRevs = entries.reduce((sum, e) => sum + (e.revisions?.length ?? 0), 0);
        api.ui.notify({
          title: 'Core Revisions Vault Report',
          description: `${totalRevs} total revisions across ${entries.length} entries; ${heavy.length} above ${s.warnWhenUnsavedRevisionsExceed} snapshots (cap ${s.retainedRevisionsCap}).`,
          variant: heavy.length > 0 ? 'warning' : 'success',
        });
      },
    },
  ],
});

export default valdevraCoreRevisionsProPlugin;
