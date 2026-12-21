import React from 'react';
import {
  Activity,
  ArrowRight,
  FilePlus2,
  Files,
  Image as ImageIcon,
  Navigation,
  Palette,
  Puzzle,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { ValdevraSlot } from '@cmsvaldevra/sdk';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DashboardView() {
  const router = useValdevraRouter();
  const { kernel, snapshot, previewDashboardThemeId } = useValdevraStore();

  if (!kernel || !snapshot) return null;

  const activeDashId =
    !snapshot.safeMode && previewDashboardThemeId
      ? previewDashboardThemeId
      : snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
  const activeDashTheme =
    kernel.getDashboardThemeById(activeDashId) ?? kernel.getActiveDashboardTheme();
  const dashConfig = kernel.getDashboardThemeConfig(activeDashTheme.manifest.id);
  const prefs = kernel.getDashboardPreferences(activeDashTheme.manifest.id);

  const publishedCount = snapshot.entries.filter((e) => e.status === 'published').length;
  const draftCount = snapshot.entries.filter((e) => e.status === 'draft').length;
  const scheduledCount = snapshot.entries.filter((e) => e.status === 'scheduled').length;
  const totalMediaBytes = snapshot.media.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
  const activeTheme =
    snapshot.registeredThemeIds.find((id) => id === snapshot.activeThemeId) ??
    snapshot.activeThemeId;
  const activePluginCount = snapshot.safeMode
    ? kernel.getAllPlugins().filter((p) => Boolean(p.manifest.isCoreModule)).length
    : snapshot.enabledPlugins.length;

  const renderWidget = (widgetId: string) => {
    switch (widgetId) {
      case 'core-kpis':
        if (!dashConfig.showQuickStats) return null;
        return (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Published Entries</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {publishedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="tabular-nums">{draftCount}</span> drafts ·{' '}
                <span className="tabular-nums">{scheduledCount}</span> scheduled
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Content Schemas</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.contentTypes.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="tabular-nums">{snapshot.blocks.length}</span> registered blocks
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">Media Library</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.media.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">{formatBytes(totalMediaBytes)} indexed</p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">System Health</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.routeCollisions.length === 0
                  ? 'Nominal'
                  : `${snapshot.routeCollisions.length} Alert`}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="tabular-nums">{snapshot.diagnostics.length}</span> diagnostic logs
              </p>
            </div>
          </div>
        );

      case 'core-plugin-slots':
        return (
          <div className="min-w-0 valdevra-slot-region">
            <ValdevraSlot
              name="admin.dashboard.widgets"
              context={{ surface: 'admin', pathname: '/admin' }}
              className="space-y-4 sm:space-y-6"
            />
          </div>
        );

      case 'core-recent-entries':
        return (
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Recent Entries</h2>
              <button
                type="button"
                onClick={() => router.push('/admin/content')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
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
                      onClick={() =>
                        router.push(cmsRoutes.contentEntry(entry.id, { from: 'dashboard' }))
                      }
                      className="block truncate text-left text-sm font-medium text-slate-900 hover:underline"
                    >
                      {entry.title}
                    </button>
                    <p className="truncate text-xs text-slate-500">
                      {entry.typeId} · <span className="capitalize">{entry.status}</span> ·{' '}
                      <span className="font-mono">{entry.slug}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(cmsRoutes.contentEntry(entry.id, { from: 'dashboard' }))
                    }
                    className="shrink-0 inline-flex items-center justify-center rounded border border-slate-200 px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-9 sm:min-h-0"
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
          </div>
        );

      case 'core-content-breakdown': {
        const total = snapshot.entries.length || 1;
        return (
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Content & Media Breakdown</h2>
              <button
                type="button"
                onClick={() => router.push('/admin/media')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
              >
                Media
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-2.5">
              {snapshot.contentTypes.map((ct) => {
                const count = snapshot.entries.filter((e) => e.typeId === ct.id).length;
                const pct = Math.round((count / total) * 100);
                return (
                  <div key={ct.id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 truncate">{ct.name}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: dashConfig.accentColor || '#0f172a',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
              <div>
                <p className="text-slate-500">Published</p>
                <p className="font-mono font-bold tabular-nums text-slate-900">{publishedCount}</p>
              </div>
              <div>
                <p className="text-slate-500">Drafts</p>
                <p className="font-mono font-bold tabular-nums text-slate-900">{draftCount}</p>
              </div>
              <div>
                <p className="text-slate-500">Media Size</p>
                <p className="font-mono font-bold tabular-nums text-slate-900">
                  {formatBytes(totalMediaBytes)}
                </p>
              </div>
            </div>
          </div>
        );
      }

      case 'core-governance-summary':
        return (
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  Governance & Access Summary
                </h2>
              </div>
              <button
                type="button"
                onClick={() => router.push('/admin/users')}
                className="text-xs font-medium text-blue-700 hover:underline shrink-0"
              >
                RBAC
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-md border border-slate-100 bg-slate-50 p-2.5">
                <p className="text-slate-500">Users</p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
                  {snapshot.users.length}
                </p>
              </div>
              <div className="rounded-md border border-slate-100 bg-slate-50 p-2.5">
                <p className="text-slate-500">Roles</p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
                  {snapshot.roles.length}
                </p>
              </div>
              <div className="rounded-md border border-slate-100 bg-slate-50 p-2.5">
                <p className="text-slate-500">Quarantined</p>
                <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
                  {snapshot.quarantinedPluginIds.length}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600">
              <span className="tabular-nums font-semibold text-slate-900">{activePluginCount}</span>{' '}
              active plugins ·{' '}
              <span className="tabular-nums font-semibold text-slate-900">
                {snapshot.routeCollisions.length}
              </span>{' '}
              route collisions ·{' '}
              <span className="tabular-nums font-semibold text-slate-900">
                {snapshot.registryCollisions.length}
              </span>{' '}
              registry namespaces.
            </p>
          </div>
        );

      case 'core-runtime-health':
        return (
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  Valdevra.js Runtime & Diagnostics
                </h2>
              </div>
              <button
                type="button"
                onClick={() => router.push('/admin/health')}
                className="text-xs font-medium text-blue-700 hover:underline shrink-0"
              >
                Inspect Health
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs font-mono">
              <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                <p className="font-sans text-[11px] text-slate-500">Phase</p>
                <p className="mt-0.5 font-semibold capitalize text-slate-900">
                  {snapshot.valdevraCore.phase}
                </p>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                <p className="font-sans text-[11px] text-slate-500">Modules</p>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {snapshot.valdevraCore.modulesCount}
                </p>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                <p className="font-sans text-[11px] text-slate-500">DI Services</p>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {snapshot.valdevraCore.servicesCount}
                </p>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                <p className="font-sans text-[11px] text-slate-500">Cache Hits</p>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {snapshot.valdevraCore.queryStats.hits}
                </p>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                <p className="font-sans text-[11px] text-slate-500">Diagnostics</p>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {snapshot.diagnostics.length}
                </p>
              </div>
              <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                <p className="font-sans text-[11px] text-slate-500">SDK</p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  v{snapshot.valdevraCore.sdkVersion}
                </p>
              </div>
            </div>
          </div>
        );

      case 'core-quick-actions':
        return (
          <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {(
                [
                  { label: 'All Content', href: cmsRoutes.content(), icon: Files },
                  { label: 'Media Library', href: cmsRoutes.media(), icon: ImageIcon },
                  { label: 'Menus', href: cmsRoutes.menus(), icon: Navigation },
                  { label: 'Dashboard Theme', href: cmsRoutes.dashboardTheme(), icon: Sliders },
                  { label: 'Website Themes', href: cmsRoutes.themes(), icon: Palette },
                  { label: 'Plugins', href: cmsRoutes.plugins(), icon: Puzzle },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => router.push(item.href)}
                    className="flex flex-col items-start gap-1.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Icon className="h-4 w-4 text-slate-600" aria-hidden="true" />
                    <span className="truncate w-full">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const visibleWidgets = prefs.widgetOrder.filter((w) => w.visible);

  return (
    <div className="space-y-[var(--admin-gap)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {snapshot.siteSettings.siteTitle} Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {dashConfig.welcomeMessage ? (
              <span>{dashConfig.welcomeMessage} · </span>
            ) : null}
            Dashboard: <strong className="text-slate-900">{activeDashTheme.manifest.name}</strong> ·
            Site theme <code className="font-mono text-xs">{activeTheme}</code> ·{' '}
            <span className="tabular-nums">{activePluginCount}</span> active plugins
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => router.push('/admin/content')}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Manage Content
          </button>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.dashboardTheme())}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            Customize Dashboard
          </button>
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.catalog('dashboard-plugins'))}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
            Dashboard Plugins
          </button>
        </div>
      </div>

      {/* Dynamic Configurable Widget Grid */}
      <div className="grid grid-cols-1 gap-[var(--admin-gap)] lg:grid-cols-2">
        {visibleWidgets.map((item) => {
          const rendered = renderWidget(item.id);
          if (!rendered) return null;
          return (
            <div
              key={item.id}
              data-dashboard-widget={item.id}
              className={item.size === 'full' ? 'lg:col-span-2 min-w-0' : 'min-w-0'}
            >
              {rendered}
            </div>
          );
        })}
      </div>

      {/* Recovery Notice */}
      {!snapshot.safeMode && dashConfig.showRecoveryBanner ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <ShieldAlert className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              Need emergency recovery? Boot ValdevraCMS Pro in Safe Mode with all non-core plugins paused and Classic CMS fallback active.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/admin?safeMode=true';
            }}
            className="shrink-0 self-start sm:self-auto rounded-md border border-slate-300 px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Launch Safe Mode
          </button>
        </div>
      ) : null}
    </div>
  );
}
