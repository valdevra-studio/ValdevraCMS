import React, { useEffect, useState } from 'react';
import { BarChart3 } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  computeReadingTime,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraPluginAPI,
} from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  showMediaStorage: z.boolean(),
  showWordVolume: z.boolean(),
});

export type ContentInsightsSettings = z.infer<typeof settingsSchema>;

const contentInsightsSettings = definePluginSettings({
  id: 'valdevra-dash-content-insights',
  title: 'Content Insights & Breakdown',
  description: 'Display real content distribution bars, total word volume, and media storage totals.',
  schema: settingsSchema,
  defaults: {
    showMediaStorage: true,
    showWordVolume: true,
  },
});

interface InsightsSnapshot {
  totalEntries: number;
  totalWords: number;
  totalMediaBytes: number;
  mediaCount: number;
  byType: { id: string; name: string; count: number }[];
  byStatus: Record<string, number>;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createContentInsightsWidget(api: ValdevraPluginAPI) {
  return function ContentInsightsWidget() {
    const [data, setData] = useState<InsightsSnapshot | null>(null);
    const [settings, setSettings] = useState<ContentInsightsSettings>(
      contentInsightsSettings.defaults
    );

    useEffect(() => {
      let alive = true;
      void (async () => {
        const [cfg, media] = await Promise.all([
          api.settings.get<ContentInsightsSettings>(),
          api.media.list().catch(() => []),
        ]);
        const types = api.content.listContentTypes();
        const lists = await Promise.all(
          types.map(async (ct) => ({
            type: ct,
            entries: await api.content.query(ct.id, { limit: 200 }),
          }))
        );
        if (!alive) return;

        let totalEntries = 0;
        let totalWords = 0;
        const byStatus: Record<string, number> = {};
        const byType = lists.map(({ type, entries }) => {
          totalEntries += entries.length;
          for (const entry of entries) {
            byStatus[entry.status] = (byStatus[entry.status] ?? 0) + 1;
            const rt = computeReadingTime(entry.blocks ?? []);
            totalWords += rt.words;
          }
          return { id: type.id, name: type.name, count: entries.length };
        });

        const totalMediaBytes = media.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);

        setSettings({ ...contentInsightsSettings.defaults, ...(cfg ?? {}) });
        setData({
          totalEntries,
          totalWords,
          totalMediaBytes,
          mediaCount: media.length,
          byType,
          byStatus,
        });
      })();
      return () => {
        alive = false;
      };
    }, []);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">Content Insights</h3>
        </div>

        {!data ? (
          <p className="text-xs text-slate-500">Computing live repository statistics...</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              {settings.showWordVolume ? (
                <div className="rounded-md bg-slate-50 border border-slate-100 p-3">
                  <p className="text-slate-500">Indexed Words</p>
                  <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900">
                    {data.totalWords.toLocaleString()}
                  </p>
                </div>
              ) : null}
              {settings.showMediaStorage ? (
                <div className="rounded-md bg-slate-50 border border-slate-100 p-3">
                  <p className="text-slate-500">Media Footprint</p>
                  <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900">
                    {formatBytes(data.totalMediaBytes)}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Entries by Content Type
              </p>
              {data.byType.length === 0 ? (
                <p className="text-xs text-slate-500">No content types registered.</p>
              ) : (
                data.byType.map((row) => {
                  const pct =
                    data.totalEntries > 0
                      ? Math.round((row.count / data.totalEntries) * 100)
                      : 0;
                  return (
                    <div key={row.id} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-800 truncate">{row.name}</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-900 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  };
}

export const valdevraDashContentInsightsPlugin = defineValdevraPlugin<ContentInsightsSettings>({
  manifest: {
    id: 'valdevra-dash-content-insights',
    name: 'Content Insights & Breakdown',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Calculates real content-type distribution, indexed word counts, and media library footprint directly from the CMS store.',
    permissions: ['content:read', 'media:read', 'ui:slots', 'settings:read', 'settings:write', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'none',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: contentInsightsSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 20,
      permission: 'content:read',
      Component: createContentInsightsWidget(api),
    },
  ],
});

export default valdevraDashContentInsightsPlugin;
