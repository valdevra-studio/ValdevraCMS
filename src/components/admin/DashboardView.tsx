import React from 'react';
import { useValdevraRouter } from '@/src/core/navigation';
import { ArrowRight, FilePlus2, Palette, Puzzle, ShieldAlert } from 'lucide-react';
import { ValdevraSlot } from '@cmsvaldevra/sdk';
import { useValdevraStore } from '@/src/core/store';

export function DashboardView() {
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();

  if (!kernel || !snapshot) return null;

  const publishedCount = snapshot.entries.filter((e) => e.status === 'published').length;
  const draftCount = snapshot.entries.filter((e) => e.status === 'draft').length;
  const activeTheme = snapshot.registeredThemeIds.find((id) => id === snapshot.activeThemeId) ?? snapshot.activeThemeId;
  const activePluginCount = snapshot.safeMode
    ? kernel.getAllPlugins().filter((p) => Boolean(p.manifest.isCoreModule)).length
    : snapshot.enabledPlugins.length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {snapshot.siteSettings.siteTitle} Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Active theme <code className="font-mono text-xs">{activeTheme}</code> ·{' '}
            <span className="tabular-nums">{activePluginCount}</span> active plugins
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push('/admin/content')}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Manage Content
          </button>
          <button
            type="button"
            onClick={() => router.push('/admin/themes')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            Themes
          </button>
          <button
            type="button"
            onClick={() => router.push('/admin/plugins')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
            Plugins
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Published Entries</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {publishedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <span className="tabular-nums">{draftCount}</span> drafts in progress
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Content Schemas</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {snapshot.contentTypes.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <span className="tabular-nums">{snapshot.blocks.length}</span> registered blocks
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Media Library</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {snapshot.media.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Indexed assets available</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">System Health</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {snapshot.routeCollisions.length === 0 ? 'Nominal' : `${snapshot.routeCollisions.length} Alert`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            <span className="tabular-nums">{snapshot.diagnostics.length}</span> diagnostic logs
          </p>
        </div>
      </div>

      {/* Plugin Dashboard Widgets Slot */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ValdevraSlot
          name="admin.dashboard.widgets"
          context={{ surface: 'admin', pathname: '/admin' }}
          className="space-y-6"
        />

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Entries</h2>
            <button
              type="button"
              onClick={() => router.push('/admin/content')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
            >
              View all
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {snapshot.entries.slice(0, 5).map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => router.push(`/admin/editor/${entry.id}`)}
                    className="block truncate text-left text-sm font-medium text-slate-900 hover:underline"
                  >
                    {entry.title}
                  </button>
                  <p className="text-xs text-slate-500">
                    {entry.typeId} · <span className="capitalize">{entry.status}</span> ·{' '}
                    <span className="font-mono">{entry.slug}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push(`/admin/editor/${entry.id}`)}
                  className="shrink-0 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recovery Notice */}
      {!snapshot.safeMode ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <ShieldAlert className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              Need emergency recovery? Boot ValdevraCMS Pro in Safe Mode with all non-core plugins paused.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/admin?safeMode=true';
            }}
            className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Launch Safe Mode
          </button>
        </div>
      ) : null}
    </div>
  );
}
