import React, { useEffect, useState } from 'react';
import { ValdevraLoadingPage } from '@/src/plugins/valdevra-loading-page/components/LoadingSpinner';
import { CalendarClock, FileEdit, ArrowRight } from '@/src/valdevra/iconsReact';
import { z } from '@/src/valdevra/zodCompat';
import {
  API_VERSION,
  definePluginSettings,
  defineValdevraPlugin,
  type ValdevraContentEntry,
  type ValdevraPluginAPI,
  type ValdevraRouteProps,
} from '@cmsvaldevra/sdk';

const settingsSchema = z.object({
  maxItems: z.number().int().min(3).max(20),
  showDrafts: z.boolean(),
  showScheduled: z.boolean(),
  showPublished: z.boolean(),
});

export type EditorialCalendarSettings = z.infer<typeof settingsSchema>;

const editorialCalendarSettings = definePluginSettings({
  id: 'valdevra-dash-editorial-calendar',
  title: 'Editorial Queue & Timeline',
  description: 'Configure which content statuses appear inside the dashboard authoring queue.',
  schema: settingsSchema,
  defaults: {
    maxItems: 6,
    showDrafts: true,
    showScheduled: true,
    showPublished: true,
  },
});

function createEditorialQueueWidget(api: ValdevraPluginAPI) {
  return function EditorialQueueWidget() {
    const [entries, setEntries] = useState<ValdevraContentEntry[]>([]);
    const [settings, setSettings] = useState<EditorialCalendarSettings>(
      editorialCalendarSettings.defaults
    );
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      let alive = true;
      void (async () => {
        try {
          const [cfg, types] = await Promise.all([
            api.settings.get<EditorialCalendarSettings>(),
            Promise.resolve(api.content.listContentTypes()),
          ]);
          const lists = await Promise.all(
            types.map((ct) => api.content.query(ct.id, { limit: 40 }))
          );
          if (!alive) return;
          const all = lists
            .flat()
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
          setSettings({ ...editorialCalendarSettings.defaults, ...(cfg ?? {}) });
          setEntries(all);
        } finally {
          if (alive) setLoading(false);
        }
      })();
      return () => {
        alive = false;
      };
    }, []);

    const filtered = entries
      .filter((entry) => {
        if (entry.status === 'draft') return settings.showDrafts;
        if (entry.status === 'scheduled') return settings.showScheduled;
        if (entry.status === 'published') return settings.showPublished;
        return false;
      })
      .slice(0, settings.maxItems);

    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarClock className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              Editorial Queue
            </h3>
          </div>
          <button
            type="button"
            onClick={() => api.routes.navigate('/admin/editorial-queue')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
          >
            Full queue
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <ValdevraLoadingPage scope="inline" label="Loading queue from content store..." className="py-4" />
        ) : filtered.length === 0 ? (
          <p className="text-xs text-slate-500">No entries match the current queue status filters.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">{entry.title}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    <span className="capitalize">{entry.status}</span> · {entry.typeId} ·{' '}
                    <span className="font-mono">
                      {entry.scheduledAt
                        ? new Date(entry.scheduledAt).toLocaleDateString()
                        : entry.updatedAt
                          ? new Date(entry.updatedAt).toLocaleDateString()
                          : '—'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => api.routes.navigate(`/admin/content/${encodeURIComponent(entry.id)}`)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                >
                  <FileEdit className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };
}

function createEditorialQueuePage(api: ValdevraPluginAPI) {
  return function EditorialQueuePage(_props: ValdevraRouteProps) {
    const [entries, setEntries] = useState<ValdevraContentEntry[]>([]);
    const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'scheduled' | 'published'>('all');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      let alive = true;
      void (async () => {
        try {
          const types = api.content.listContentTypes();
          const lists = await Promise.all(types.map((ct) => api.content.query(ct.id, { limit: 100 })));
          if (!alive) return;
          setEntries(
            lists.flat().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
          );
        } finally {
          if (alive) setLoading(false);
        }
      })();
      return () => {
        alive = false;
      };
    }, []);

    const visible =
      statusFilter === 'all' ? entries : entries.filter((e) => e.status === statusFilter);

    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Editorial Queue & Timeline
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Live authoring queue sourced directly from the ValdevraCMS content repository.
            </p>
          </div>
          <div className="valdevra-scroll-strip flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(['all', 'draft', 'scheduled', 'published'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {loading ? (
            <ValdevraLoadingPage scope="inline" label="Loading content entries..." className="py-6" />
          ) : visible.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No entries found for this status.</p>
          ) : (
            <div className="valdevra-table-scroll">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Title</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Revisions</th>
                    <th className="px-4 py-2.5 font-semibold">Updated</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-900 max-w-[260px] truncate">
                        {entry.title}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{entry.typeId}</td>
                      <td className="px-4 py-2.5 capitalize text-slate-700">{entry.status}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                        {entry.revisions?.length ?? 0}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            api.routes.navigate(`/admin/content/${encodeURIComponent(entry.id)}`)
                          }
                          className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Open Editor
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };
}

export const valdevraDashEditorialCalendarPlugin = defineValdevraPlugin<EditorialCalendarSettings>({
  manifest: {
    id: 'valdevra-dash-editorial-calendar',
    name: 'Editorial Queue & Timeline',
    version: '1.0.0',
    apiVersion: API_VERSION,
    author: 'ValdevraCMS Core',
    description:
      'Adds a live draft, scheduled, and published editorial timeline widget plus a dedicated queue view to the administration dashboard.',
    permissions: ['content:read', 'ui:slots', 'routes:admin', 'ui:menus', 'settings:read', 'settings:write', 'hooks:read'],
    responsive: {
      supportedViewports: ['mobile', 'tablet', 'desktop', 'ultrawide'],
      fluidLayout: true,
      mobileNavigation: 'scrollable-tabs',
      touchFriendly: true,
      containerQueries: true,
      minViewportPx: 320,
    },
  },
  settings: editorialCalendarSettings,
  slots: (api) => [
    {
      slotName: 'admin.dashboard.widgets',
      priority: 15,
      permission: 'content:read',
      Component: createEditorialQueueWidget(api),
    },
  ],
  adminMenus: [
    {
      id: 'dash-editorial-queue',
      label: 'Editorial Queue',
      path: '/admin/editorial-queue',
      group: 'Extensions',
      icon: 'Files',
      order: 30,
      permission: 'content:read',
    },
  ],
  adminRoutes: (api) => [
    {
      id: 'dash-editorial-queue-route',
      path: '/admin/editorial-queue',
      title: 'Editorial Queue',
      permission: 'content:read',
      Component: createEditorialQueuePage(api),
    },
  ],
});

export default valdevraDashEditorialCalendarPlugin;
