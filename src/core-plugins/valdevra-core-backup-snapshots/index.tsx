import { defineValdevraPlugin } from '@cmsvaldevra/sdk';
import { valdevraCoreBackupSnapshotsManifest } from './manifest';
import {
  coreBackupSnapshotsSettingsConfig,
  type CoreBackupSnapshotsSettings,
} from './settings';

export { valdevraCoreBackupSnapshotsManifest, coreBackupSnapshotsSettingsConfig };

export interface CoreCheckpointSummary {
  id: string;
  label: string;
  entryCount: number;
  pluginCount: number;
  estimatedKb: number;
  createdAt: string;
}

const CHECKPOINTS_KEY = 'core_checkpoints_v1';

export function estimateJsonKilobytes(payload: unknown): number {
  const bytes = JSON.stringify(payload ?? {}).length;
  return Math.max(1, Math.round((bytes / 1024) * 10) / 10);
}

export function buildSnapshotDescriptor(
  prefix: string,
  entryCount: number,
  pluginCount: number,
  estimatedKb: number
): CoreCheckpointSummary {
  const cleanPrefix = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'core-ckpt';
  const now = new Date();
  return {
    id: `${cleanPrefix}-${now.getTime().toString(36)}`,
    label: `${cleanPrefix} (${entryCount} entries / ${pluginCount} plugins)`,
    entryCount,
    pluginCount,
    estimatedKb,
    createdAt: now.toISOString(),
  };
}

export const valdevraCoreBackupSnapshotsPlugin = defineValdevraPlugin<CoreBackupSnapshotsSettings>({
  manifest: valdevraCoreBackupSnapshotsManifest,
  settings: coreBackupSnapshotsSettingsConfig,
  services: (api, ctx) => ({
    'core:snapshot-engine': {
      createCheckpoint: async () => {
        const s = ctx.getSettings();
        const entries = await api.content.query('*');
        const media = s.includeMediaManifest ? await api.media.list() : [];
        const pluginIds = api.runtime.listActivePluginIds();
        const siteCfg = s.includePluginSettings ? api.settings.getSiteSettings() : null;
        const themeCfg = s.includeThemeCustomizers ? api.settings.getThemeConfig() : null;
        const payload = {
          entries: entries.map((e) => ({ id: e.id, slug: e.slug, status: e.status })),
          mediaCount: media.length,
          siteCfg,
          themeCfg,
          mode: s.compressionHint,
        };
        const existing = (await api.storage.get<CoreCheckpointSummary[]>(CHECKPOINTS_KEY)) ?? [];
        const summary = buildSnapshotDescriptor(
          s.snapshotLabelPrefix,
          entries.length,
          pluginIds.length,
          estimateJsonKilobytes(payload)
        );
        const next = [summary, ...existing].slice(0, s.maxStoredCheckpoints);
        await api.storage.set(CHECKPOINTS_KEY, next);
        return summary;
      },
      listCheckpoints: async () =>
        (await api.storage.get<CoreCheckpointSummary[]>(CHECKPOINTS_KEY)) ?? [],
      getPolicy: () => ({
        autoBeforeBulk: ctx.getSettings().autoCheckpointBeforeBulkEdit,
        maxStored: ctx.getSettings().maxStoredCheckpoints,
      }),
    },
  }),
  hooks: (api, ctx) => ({
    actions: [
      {
        hook: 'content:afterDelete',
        priority: 25,
        handler: async () => {
          const s = ctx.getSettings();
          if (!s.autoCheckpointBeforeBulkEdit) return;
          const entries = await api.content.query('*');
          const summary = buildSnapshotDescriptor(
            `${s.snapshotLabelPrefix}-auto`,
            entries.length,
            api.runtime.listActivePluginIds().length,
            estimateJsonKilobytes(entries)
          );
          const existing = (await api.storage.get<CoreCheckpointSummary[]>(CHECKPOINTS_KEY)) ?? [];
          await api.storage.set(
            CHECKPOINTS_KEY,
            [summary, ...existing].slice(0, s.maxStoredCheckpoints)
          );
        },
      },
    ],
  }),
  commands: (api, ctx) => [
    {
      id: 'core-snapshot-save',
      label: 'Core Snapshots: Save Local Checkpoint Summary',
      group: 'Core SDK',
      action: async () => {
        const s = ctx.getSettings();
        const entries = await api.content.query('*');
        const summary = buildSnapshotDescriptor(
          s.snapshotLabelPrefix,
          entries.length,
          api.runtime.listActivePluginIds().length,
          estimateJsonKilobytes(entries)
        );
        const existing = (await api.storage.get<CoreCheckpointSummary[]>(CHECKPOINTS_KEY)) ?? [];
        await api.storage.set(CHECKPOINTS_KEY, [summary, ...existing].slice(0, s.maxStoredCheckpoints));
        api.ui.notify({
          title: 'Core Checkpoint Saved',
          description: `${summary.label} (~${summary.estimatedKb} KB, ${s.compressionHint}).`,
          variant: 'success',
        });
      },
    },
  ],
});

export default valdevraCoreBackupSnapshotsPlugin;
