import React, { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  EyeOff,
  FilePlus2,
  Files,
  Image as ImageIcon,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Navigation,
  Palette,
  Plus,
  Puzzle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from '@/src/valdevra/iconsReact';
import { ValdevraSlot, type ValdevraDashboardWidgetLayoutItem } from '@cmsvaldevra/sdk';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import {
  DASHBOARD_WIDGET_CATALOG,
  DASHBOARD_WIDGET_STYLE_PRESETS,
  findDashboardWidgetDescriptor,
  getDashboardWidgetStylePreset,
  isDashboardWidgetCompatible,
  setDashboardWidgetStylePreset,
  type DashboardWidgetStylePreset,
} from '@/src/catalog/widgetsCatalog';
import { useValdevraRouter } from '@/src/core/navigation';
import { cmsRoutes } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { AdaptiveDashboardWidget } from './widgets/AdaptiveDashboardWidgets';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DashboardView() {
  const router = useValdevraRouter();
  const { kernel, snapshot, previewDashboardThemeId } = useValdevraStore();
  const [editingLayout, setEditingLayout] = useState(false);
  const [styleRefreshKey, setStyleRefreshKey] = useState(0);

  if (!kernel || !snapshot) return null;

  const canCustomize = kernel.can('settings:write');
  const activeDashId =
    !snapshot.safeMode && previewDashboardThemeId
      ? previewDashboardThemeId
      : snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
  const activeDashTheme =
    kernel.getDashboardThemeById(activeDashId) ?? kernel.getActiveDashboardTheme();
  const dashConfig = kernel.getDashboardThemeConfig(activeDashTheme.manifest.id);
  const prefs = kernel.getDashboardPreferences(activeDashTheme.manifest.id);
  void styleRefreshKey;
  const widgetStylePreset: DashboardWidgetStylePreset = getDashboardWidgetStylePreset(
    activeDashTheme.manifest.id
  );
  const accentColor = dashConfig.accentColor || activeDashTheme.tokens.colors.accent || '#0f172a';

  const publishedCount = snapshot.entries.filter((e) => e.status === 'published').length;
  const draftCount = snapshot.entries.filter((e) => e.status === 'draft').length;
  const scheduledCount = snapshot.entries.filter((e) => e.status === 'scheduled').length;
  const archivedCount = snapshot.entries.filter((e) => e.status === 'archived').length;
  const totalMediaBytes = snapshot.media.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
  const activeTheme =
    snapshot.registeredThemeIds.find((id) => id === snapshot.activeThemeId) ??
    snapshot.activeThemeId;
  const activePluginCount = snapshot.safeMode
    ? kernel.getAllPlugins().filter((p) => Boolean(p.manifest.isCoreModule)).length
    : snapshot.enabledPlugins.length;

  const updateWidgetOrder = async (next: ValdevraDashboardWidgetLayoutItem[]) => {
    await kernel.updateDashboardPreferences(activeDashTheme.manifest.id, {
      ...prefs,
      widgetOrder: next,
    });
  };

  const moveVisibleWidget = (widgetId: string, delta: -1 | 1) => {
    const order = [...prefs.widgetOrder];
    const currentIdx = order.findIndex((w) => w.id === widgetId);
    if (currentIdx === -1) return;
    let targetIdx = currentIdx + delta;
    while (targetIdx >= 0 && targetIdx < order.length && !order[targetIdx].visible) {
      targetIdx += delta;
    }
    if (targetIdx < 0 || targetIdx >= order.length) return;
    const [item] = order.splice(currentIdx, 1);
    if (!item) return;
    order.splice(targetIdx, 0, item);
    void updateWidgetOrder(order);
  };

  const toggleWidgetSize = (widgetId: string) => {
    const next = prefs.widgetOrder.map((w) =>
      w.id === widgetId ? { ...w, size: w.size === 'full' ? ('half' as const) : ('full' as const) } : w
    );
    void updateWidgetOrder(next);
  };

  const setWidgetVisible = (widgetId: string, visible: boolean) => {
    const next = prefs.widgetOrder.map((w) => (w.id === widgetId ? { ...w, visible } : w));
    void updateWidgetOrder(next);
  };

  const addCompatibleWidget = (widgetId: string, defaultSize: 'half' | 'full') => {
    const exists = prefs.widgetOrder.some((w) => w.id === widgetId);
    const next = exists
      ? prefs.widgetOrder.map((w) => (w.id === widgetId ? { ...w, visible: true } : w))
      : [...prefs.widgetOrder, { id: widgetId, size: defaultSize, visible: true }];
    void updateWidgetOrder(next);
  };

  const handleStylePresetChange = (preset: DashboardWidgetStylePreset) => {
    setDashboardWidgetStylePreset(activeDashTheme.manifest.id, preset);
    setStyleRefreshKey((n) => n + 1);
  };

  const renderWidget = (widgetId: string) => {
    switch (widgetId) {
      case 'core-kpis':
        if (!dashConfig.showQuickStats) return null;
        return (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => router.push(cmsRoutes.content({ status: 'published' }))}
              className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300 transition-colors"
            >
              <p className="text-xs font-medium text-slate-500">Published Entries</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {publishedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="tabular-nums">{draftCount}</span> drafts ·{' '}
                <span className="tabular-nums">{scheduledCount}</span> scheduled ·{' '}
                <span className="tabular-nums">{archivedCount}</span> archived
              </p>
            </button>

            <button
              type="button"
              onClick={() => router.push(cmsRoutes.content())}
              className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300 transition-colors"
            >
              <p className="text-xs font-medium text-slate-500">Content Schemas</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.contentTypes.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="tabular-nums">{snapshot.blocks.length}</span> registered blocks
              </p>
            </button>

            <button
              type="button"
              onClick={() => router.push(cmsRoutes.media())}
              className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300 transition-colors"
            >
              <p className="text-xs font-medium text-slate-500">Media Library</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.media.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">{formatBytes(totalMediaBytes)} indexed</p>
            </button>

            <button
              type="button"
              onClick={() => router.push(cmsRoutes.health())}
              className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 text-left hover:border-slate-300 transition-colors"
            >
              <p className="text-xs font-medium text-slate-500">System Health</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.routeCollisions.length === 0
                  ? 'Nominal'
                  : `${snapshot.routeCollisions.length} Alert`}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <span className="tabular-nums">{snapshot.diagnostics.length}</span> diagnostic logs
              </p>
            </button>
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

            {snapshot.entries.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No content entries yet. Create your first page or article from Content Engine.
              </p>
            ) : (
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
            )}
          </div>
        );

      case 'core-content-breakdown': {
        const total = snapshot.entries.length || 1;
        return (
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Content &amp; Media Breakdown</h2>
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-slate-100 pt-3 text-xs">
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.content({ status: 'published' }))}
                className="text-left hover:underline"
              >
                <p className="text-slate-500">Published</p>
                <p className="font-mono font-bold tabular-nums text-slate-900">{publishedCount}</p>
              </button>
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.content({ status: 'draft' }))}
                className="text-left hover:underline"
              >
                <p className="text-slate-500">Drafts</p>
                <p className="font-mono font-bold tabular-nums text-slate-900">{draftCount}</p>
              </button>
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.content({ status: 'scheduled' }))}
                className="text-left hover:underline"
              >
                <p className="text-slate-500">Scheduled</p>
                <p className="font-mono font-bold tabular-nums text-slate-900">{scheduledCount}</p>
              </button>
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
                  Governance &amp; Access Summary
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
                  Valdevra.js Runtime &amp; Diagnostics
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
            {snapshot.diagnostics.length > 0 ? (
              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {snapshot.diagnostics.slice(0, 3).map((log) => (
                  <div key={log.id} className="flex items-start justify-between gap-3 py-1.5 text-xs">
                    <p className="text-slate-700 min-w-0 truncate">
                      <span className="font-mono font-semibold text-slate-900">
                        [{log.level.toUpperCase()}]
                      </span>{' '}
                      {log.message}
                    </p>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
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
                  { label: 'Configure Dashboard', href: cmsRoutes.dashboardTheme(), icon: Sliders },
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
        return (
          <AdaptiveDashboardWidget
            widgetId={widgetId}
            snapshot={snapshot}
            activeDashTheme={activeDashTheme}
            dashConfig={dashConfig}
            activePluginCount={activePluginCount}
            onNavigate={(href) => router.push(href)}
          />
        );
    }
  };

  const visibleWidgets = prefs.widgetOrder.filter((w) => w.visible);
  const hiddenWidgets = prefs.widgetOrder.filter((w) => !w.visible);
  const presentWidgetIds = new Set(prefs.widgetOrder.map((w) => w.id));
  const compatibleAvailableWidgets = DASHBOARD_WIDGET_CATALOG.filter(
    (w) =>
      !presentWidgetIds.has(w.id) &&
      isDashboardWidgetCompatible(w, activeDashTheme.manifest.id)
  );
  const widgetWrapperClass =
    widgetStylePreset === 'elevated'
      ? 'shadow-sm hover:shadow-md transition-shadow rounded-lg'
      : widgetStylePreset === 'minimal'
        ? '[&>div]:!shadow-none [&>div]:!bg-transparent [&>div]:!border-slate-300/70'
        : widgetStylePreset === 'accent-rail'
          ? 'border-t-2 rounded-t-lg pt-0.5'
          : '';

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
          {canCustomize ? (
            <button
              type="button"
              aria-pressed={editingLayout}
              onClick={() => setEditingLayout((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                editingLayout
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {editingLayout ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Done Editing
                </>
              ) : (
                <>
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Layout
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => router.push(cmsRoutes.dashboardTheme())}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            Customize Theme
          </button>
        </div>
      </div>

      {/* Inline Widget Manager Toolbar */}
      {editingLayout && canCustomize ? (
        <div
          role="region"
          aria-label="Dashboard layout editor"
          className="rounded-lg border border-slate-300 bg-white p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Editing Layout for {activeDashTheme.manifest.name}
              </h2>
              <p className="text-xs text-slate-500">
                Reorder, resize, or toggle widgets below. Changes persist automatically.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void kernel.resetDashboardPreferences(activeDashTheme.manifest.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restore Defaults
              </button>
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.catalog('dashboard-widgets'))}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Widget Catalog
              </button>
              <button
                type="button"
                onClick={() => router.push(cmsRoutes.catalog('dashboard-plugins'))}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
                Plugin Widgets
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Widget style:</span>
            {DASHBOARD_WIDGET_STYLE_PRESETS.map((preset) => {
              const active = widgetStylePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  aria-pressed={active}
                  onClick={() => handleStylePresetChange(preset.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {hiddenWidgets.length > 0 ? (
            <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Restore hidden widget:</span>
              {hiddenWidgets.map((w) => {
                const desc = findDashboardWidgetDescriptor(w.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWidgetVisible(w.id, true)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    {desc?.title ?? w.id}
                  </button>
                );
              })}
            </div>
          ) : null}

          {compatibleAvailableWidgets.length > 0 ? (
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <p className="text-xs font-medium text-slate-500">
                Add compatible widgets for {activeDashTheme.manifest.name}:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {compatibleAvailableWidgets.map((widget) => (
                  <button
                    key={widget.id}
                    type="button"
                    onClick={() => addCompatibleWidget(widget.id, widget.defaultSize)}
                    className="flex items-start justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-left hover:bg-slate-100 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {widget.title}
                      </p>
                      <p className="text-[11px] text-slate-500 line-clamp-1">
                        {widget.category} · {widget.defaultSize}
                      </p>
                    </div>
                    <Plus className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-600" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Dynamic Configurable Widget Grid */}
      <div className="grid grid-cols-1 gap-[var(--admin-gap)] lg:grid-cols-2">
        {visibleWidgets.map((item, idx) => {
          const rendered = renderWidget(item.id);
          if (!rendered && !editingLayout) return null;
          const desc = findDashboardWidgetDescriptor(item.id);
          return (
            <div
              key={item.id}
              data-dashboard-widget={item.id}
              className={`${item.size === 'full' ? 'lg:col-span-2' : ''} min-w-0 space-y-2`}
            >
              {editingLayout && canCustomize ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs">
                  <span className="font-semibold text-slate-700 truncate">
                    {desc?.title ?? item.id}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move ${desc?.title ?? item.id} up`}
                      onClick={() => moveVisibleWidget(item.id, -1)}
                      className="rounded border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === visibleWidgets.length - 1}
                      aria-label={`Move ${desc?.title ?? item.id} down`}
                      onClick={() => moveVisibleWidget(item.id, 1)}
                      className="rounded border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Toggle width for ${desc?.title ?? item.id}`}
                      onClick={() => toggleWidgetSize(item.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {item.size === 'full' ? (
                        <>
                          <Minimize2 className="h-3 w-3" aria-hidden="true" />
                          Half
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3 w-3" aria-hidden="true" />
                          Full
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Hide ${desc?.title ?? item.id}`}
                      onClick={() => setWidgetVisible(item.id, false)}
                      className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                    >
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      Hide
                    </button>
                  </div>
                </div>
              ) : null}
              <div
                className={widgetWrapperClass}
                style={widgetStylePreset === 'accent-rail' ? { borderTopColor: accentColor } : undefined}
              >
                {rendered}
              </div>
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
