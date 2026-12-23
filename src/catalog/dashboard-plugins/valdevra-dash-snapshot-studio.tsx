import React, { useEffect, useState } from 'react';
import { Camera, Layers, Loader2, Settings, Sparkles } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';
import {
  DEFAULT_SNAPSHOT_STUDIO_SETTINGS,
  SNAPSHOT_STUDIO_PLUGIN_ID,
  useComponentSnapshots,
  type SnapshotStudioSettings,
} from '@/src/core/componentSnapshots';
import {
  requestSnapshotBatchRun,
  useSnapshotBatchProgress,
} from '@/src/core/snapshotTargets';

export { SNAPSHOT_STUDIO_PLUGIN_ID, DEFAULT_SNAPSHOT_STUDIO_SETTINGS, type SnapshotStudioSettings };

export const snapshotStudioSettingsSchema = z.object({
  autoGenerateAllOnActivate: z.boolean(),
  autoCaptureOnSave: z.boolean(),
  autoSyncToMedia: z.boolean(),
  hideManualButtonsWhenAutoActive: z.boolean(),
  showFeaturedImages: z.boolean(),
  showSourceBadge: z.boolean(),
  showCardCaptureButtons: z.boolean(),
  showRemoveButtons: z.boolean(),
  showBatchToolbar: z.boolean(),
  showSettingsCaptureButtons: z.boolean(),
  showInspectButton: z.boolean(),
  showLivePreviewToggle: z.boolean(),
  showDownloadButton: z.boolean(),
  showSaveToMediaButton: z.boolean(),
  imageFormat: z.enum(['webp', 'png']),
  imageQuality: z.number().int().min(60).max(95),
});

const snapshotStudioSettings = definePluginSettings({
  id: SNAPSHOT_STUDIO_PLUGIN_ID,
  title: 'Snapshot Studio (Print Screen)',
  description:
    'Automatically generates featured UI & background settings screenshots for all catalog items and your account themes & plugins on activation. Manual Update/Capture/Remove buttons can be hidden automatically while auto-generation is active, or toggled individually. Deactivating this plugin completely hides and disables all featured screenshots.',
  schema: snapshotStudioSettingsSchema,
  defaults: DEFAULT_SNAPSHOT_STUDIO_SETTINGS,
});

function createSnapshotStudioWidget(api: ValdevraPluginAPI) {
  return function SnapshotStudioDashboardWidget() {
    const snapshots = useComponentSnapshots();
    const progress = useSnapshotBatchProgress();
    const [cfg, setCfg] = useState<SnapshotStudioSettings>(DEFAULT_SNAPSHOT_STUDIO_SETTINGS);

    useEffect(() => {
      let alive = true;
      void api.settings.get<SnapshotStudioSettings>().then((val) => {
        if (alive && val) setCfg({ ...DEFAULT_SNAPSHOT_STUDIO_SETTINGS, ...val });
      });
      return () => {
        alive = false;
      };
    }, []);

    const autoHidingButtons =
      cfg.autoGenerateAllOnActivate && cfg.hideManualButtonsWhenAutoActive;
    const showManualGenerate = cfg.showCardCaptureButtons && !autoHidingButtons;

    const total = Object.keys(snapshots).length;
    const byKind = Object.values(snapshots).reduce<Record<string, number>>((acc, rec) => {
      acc[rec.kind] = (acc[rec.kind] ?? 0) + 1;
      return acc;
    }, {});

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                Snapshot Studio
              </h3>
              <p className="text-[11px] text-slate-500">
                {cfg.autoGenerateAllOnActivate
                  ? autoHidingButtons
                    ? 'Auto · Clean UI'
                    : 'Auto · Controls visible'
                  : 'Manual mode'}{' '}
                · {cfg.imageFormat.toUpperCase()} {cfg.imageQuality}%
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => api.routes.navigate(`/admin/plugins/${SNAPSHOT_STUDIO_PLUGIN_ID}`)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Settings className="h-3 w-3" aria-hidden="true" />
            Settings
          </button>
        </div>

        {progress.running ? (
          <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 truncate">
                <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-hidden="true" />
                Generating featured images...
              </span>
              <span className="font-mono text-slate-600 tabular-nums shrink-0">
                {progress.done}/{progress.total}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-slate-900 transition-[width] duration-150"
                style={{
                  width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-2">
            <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {total}
            </div>
            <div className="text-[10px] text-slate-500">Featured</div>
          </div>
          <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-2">
            <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {(byKind['website-theme'] ?? 0) + (byKind['dashboard-theme'] ?? 0)}
            </div>
            <div className="text-[10px] text-slate-500">Themes</div>
          </div>
          <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-2">
            <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {(byKind['plugin'] ?? 0) + (byKind['dashboard-plugin'] ?? 0) + (byKind['core-plugin'] ?? 0)}
            </div>
            <div className="text-[10px] text-slate-500">Plugins</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
          {showManualGenerate ? (
            <button
              type="button"
              disabled={progress.running}
              onClick={() => requestSnapshotBatchRun({ onlyMissing: false })}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Generate All
            </button>
          ) : (
            <span className="text-slate-500">
              {autoHidingButtons ? 'Manual buttons auto-hidden' : 'Capture buttons hidden'}
            </span>
          )}
          <button
            type="button"
            onClick={() => api.routes.navigate('/admin/catalog/themes')}
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            Open Catalog
          </button>
        </div>
      </div>
    );
  };
}

export const valdevraDashSnapshotStudioPlugin = defineValdevraPlugin<SnapshotStudioSettings>({
  manifest: {
    id: SNAPSHOT_STUDIO_PLUGIN_ID,
    name: 'Snapshot Studio (Print Screen)',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Modular UI print-screen and featured image studio for themes, widgets, plugins, and Core modules. Deactivating hides and disables all featured screenshots across the CMS.',
    permissions: ['ui:slots', 'media:read', 'media:write', 'settings:read', 'settings:write', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'none',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: snapshotStudioSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 12,
      Component: createSnapshotStudioWidget(api),
    },
  ],
});

export default valdevraDashSnapshotStudioPlugin;
