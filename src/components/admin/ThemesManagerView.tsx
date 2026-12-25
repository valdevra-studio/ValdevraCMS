import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  Eye,
  LayoutDashboard,
  Palette,
  Plug,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sliders,
  Store,
  Trash2,
  Upload,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type {
  ValdevraComplianceReport,
  ValdevraDashboardTheme,
  ValdevraTheme,
} from '@cmsvaldevra/sdk';
import {
  getThemePresets,
  resolveThemeDependencyStatus,
} from '@/src/catalog/themeRecipes';
import { activateThemeWithDependencies } from '@/src/core/themeActivation';
import { checkThemeCompliance } from '@/src/core/compliance';
import { navigateWithValdevra } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import { useValdevraStore } from '@/src/core/store';
import { DashboardThemePreviewMini } from './DashboardThemePreviewMini';
import { DashboardPluginApprovalModal } from './DashboardPluginApprovalModal';
import {
  buildSnapshotKey,
  useComponentSnapshots,
} from '@/src/core/componentSnapshots';
import {
  dashboardThemeToSnapshotInput,
  themeToSnapshotInput,
} from '@/src/core/snapshotTargets';
import { CatalogSnapshotBar } from './snapshots/CatalogSnapshotBar';
import { FeaturedImageBanner } from './snapshots/FeaturedImageBanner';

interface ThemesManagerViewProps {
  initialTab?: 'website' | 'dashboard';
}

export function ThemesManagerView({ initialTab = 'website' }: ThemesManagerViewProps) {
  const { kernel, snapshot, activeProjectId, previewDashboardThemeId, setPreviewDashboardThemeId } = useValdevraStore();
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [dashApprovalModal, setDashApprovalModal] = useState<{
    theme: ValdevraDashboardTheme;
    mode: 'activate' | 'install-only';
  } | null>(null);

  const catalogEntries = useMemo(() => (kernel ? kernel.getThemeCatalog() : []), [kernel]);
  const snapshots = useComponentSnapshots();

  if (!kernel || !snapshot) return null;

  const activeTab = initialTab;

  const canManage = kernel.can('settings:write');
  const userThemeIds = kernel.getUserThemeIds();
  const externalThemeSet = new Set(snapshot.externalThemePackageIds ?? []);

  const handleExportExternalTheme = (themeId: string) => {
    if (typeof window === 'undefined') return;
    const pkg = kernel.exportExternalPackage('theme', themeId);
    if (!pkg) return;
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${themeId}.valdevra.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resolveTheme = (themeId: string): ValdevraTheme | undefined =>
    kernel.getThemeById(themeId) ?? kernel.getCatalogThemeEntry(themeId)?.theme;

  const scopedThemeIds = activeProjectId
    ? Array.from(
        new Set([
          ...(kernel.getProjectIsolationReport(activeProjectId)?.installedThemes ?? []),
          'valdevra-core-theme',
        ])
      )
    : userThemeIds;

  const userThemes = scopedThemeIds
    .map((id) => resolveTheme(id))
    .filter((t): t is ValdevraTheme => Boolean(t));

  const navigateView = (path: string) => {
    navigateWithValdevra(path);
  };

  const handleRunCheck = (theme: ValdevraTheme) => {
    setComplianceReport(checkThemeCompliance(theme));
  };

  const openThemeSettings = (themeId: string, sectionId?: string) => {
    navigateWithValdevra(
      activeProjectId
        ? cmsRoutes.projectThemeSettings(activeProjectId, themeId, sectionId)
        : cmsRoutes.themeSettings(themeId, sectionId, { from: 'themes' })
    );
  };

  const handleActivateTheme = async (themeId: string) => {
    await activateThemeWithDependencies(kernel, themeId);
  };

  const activeScopeProject = activeProjectId
    ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
    : undefined;

  return (
    <div className="space-y-6">
      {activeTab !== 'dashboard' && (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            activeProjectId
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100'
              : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200'
          }`}
        >
          {activeProjectId ? (
            <span>
              <strong>Project Scope:</strong> {activeScopeProject?.name ?? activeProjectId}{' '}
              <code className="font-mono text-[11px]">({activeProjectId})</code> — Activating or customizing a theme here affects this project only and never alters Valdevra Studio or other projects.
            </span>
          ) : (
            <span>
              <strong>Studio Scope:</strong> Global theme library. Project themes are installed and activated inside their owning project.
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeTab === 'dashboard'
              ? 'My Dashboard Themes'
              : activeProjectId
                ? `${activeScopeProject?.name ?? activeProjectId} Themes`
                : 'My Themes'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeTab === 'dashboard'
              ? 'Manage installed administration dashboard themes independently from public storefront themes.'
              : activeProjectId
                ? "Manage themes installed in this project and click each theme's settings icon to customize its tokens and layout."
                : "Manage personal account themes and click each theme's settings icon to customize its tokens and layout."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-auto">
          {activeTab === 'dashboard' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  navigateView(
                    activeProjectId
                      ? cmsRoutes.projectDashboardTheme(activeProjectId)
                      : cmsRoutes.dashboardTheme()
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                Configure Active Dashboard
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateView(
                    activeProjectId
                      ? cmsRoutes.projectCatalog(activeProjectId, 'dashboard-themes')
                      : cmsRoutes.catalog('dashboard-themes')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                Dashboard Theme Catalog
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!canManage}
                onClick={() => {
                  navigateView(
                    activeProjectId
                      ? cmsRoutes.projectThemesInstall(activeProjectId)
                      : cmsRoutes.themesInstall({ from: 'themes' })
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap disabled:opacity-40 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Theme
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateView(
                    activeProjectId
                      ? cmsRoutes.projectApi(activeProjectId, 'theme-api')
                      : cmsRoutes.api('theme-api')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                Theme API
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateView(
                    activeProjectId
                      ? cmsRoutes.projectCatalog(activeProjectId, 'themes')
                      : cmsRoutes.catalog('themes')
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                Open Theme Catalog ({catalogEntries.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Installed Themes Sub-Tabs: Website vs. Dashboard */}
      <div
        role="tablist"
        aria-label="Installed theme types"
        className="valdevra-scroll-strip flex w-full sm:w-fit flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'website'}
          onClick={() =>
            navigateView(activeProjectId ? cmsRoutes.projectThemes(activeProjectId) : cmsRoutes.themes())
          }
          className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
            activeTab === 'website'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Website Themes ({userThemes.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dashboard'}
          onClick={() =>
            navigateView(
              activeProjectId
                ? cmsRoutes.projectDashboardThemes(activeProjectId)
                : cmsRoutes.dashboardThemes()
            )
          }
          className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
            activeTab === 'dashboard'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Dashboard Themes ({kernel.getUserDashboardThemeIds().length})</span>
        </button>
      </div>

      {activeTab === 'dashboard' ? (() => {
        const installedDashIds = kernel.getUserDashboardThemeIds();
        const activeDashId = snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
        const prevDashId = snapshot.previousDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
        const canRollback = prevDashId !== activeDashId && Boolean(kernel.getDashboardThemeById(prevDashId));
        const installedDashThemes = installedDashIds
          .map((id) => kernel.getDashboardThemeById(id))
          .filter((t): t is NonNullable<typeof t> => Boolean(t));

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                <strong className="tabular-nums text-slate-900">{installedDashThemes.length}</strong>{' '}
                dashboard themes installed · Active:{' '}
                <code className="font-mono text-slate-900">{activeDashId}</code>
              </span>
              {canRollback ? (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => void kernel.rollbackDashboardTheme()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Roll back to {kernel.getDashboardThemeById(prevDashId)?.manifest.name ?? prevDashId}
                </button>
              ) : null}
            </div>

            <CatalogSnapshotBar
              kernel={kernel}
              kind="dashboard-theme"
              label="My Dashboard Themes"
              items={installedDashThemes.map((dt) => dashboardThemeToSnapshotInput(dt))}
              snapshots={snapshots}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {installedDashThemes.map((dt) => {
                const dashSnapInput = dashboardThemeToSnapshotInput(dt);
                const dashSnapRec = snapshots[buildSnapshotKey('dashboard-theme', dt.manifest.id)];
                const isDashActive = dt.manifest.id === activeDashId;
                const isFallback = Boolean(dt.manifest.isCoreFallback || dt.manifest.id === DEFAULT_DASHBOARD_THEME_ID);
                const isPreviewing = previewDashboardThemeId === dt.manifest.id;
                const linkedCount = kernel
                  .getDashboardThemeLinkedPlugins(dt.manifest.id)
                  .filter((pid) => snapshot.enabledPlugins.includes(pid)).length;
                const pendingDepsCount = dt.manifest.dependencies.filter((dep) => {
                  const exists = Boolean(
                    kernel.getPluginById(dep.pluginId) ??
                      kernel.getCatalogPluginEntry(dep.pluginId)?.plugin
                  );
                  if (!exists) return false;
                  const tLinked = kernel.getDashboardThemeLinkedPlugins(dt.manifest.id);
                  return !(
                    tLinked.includes(dep.pluginId) && snapshot.enabledPlugins.includes(dep.pluginId)
                  );
                }).length;

                return (
                  <div
                    key={dt.manifest.id}
                    data-testid={`installed-dashboard-theme-${dt.manifest.id}`}
                    className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <FeaturedImageBanner
                        kernel={kernel}
                        input={dashSnapInput}
                        snapshotRecord={dashSnapRec}
                        compact
                        fallback={<DashboardThemePreviewMini theme={dt} active={isDashActive} fillContainer />}
                      />
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base font-semibold text-slate-900">{dt.manifest.name}</h2>
                          <span className="font-mono text-[10px] text-slate-500">
                            v{dt.manifest.version}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {dt.manifest.category} ·{' '}
                          {isDashActive ? (
                            <span className="font-semibold text-emerald-700">Active Dashboard</span>
                          ) : isFallback ? (
                            'Safe Mode Fallback'
                          ) : (
                            'Installed'
                          )}
                          {linkedCount > 0 ? ` · ${linkedCount} linked plugin${linkedCount === 1 ? '' : 's'}` : ''}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">{dt.manifest.description}</p>
                        <p className="font-mono text-[10px] text-slate-500">
                          {dt.manifest.navStyle} · {dt.manifest.density} · {dt.manifest.appearance}
                        </p>
                        {pendingDepsCount > 0 ? (
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() =>
                              setDashApprovalModal({ theme: dt, mode: isDashActive ? 'install-only' : 'activate' })
                            }
                            className="mt-1 inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                          >
                            <Plug className="h-3 w-3" aria-hidden="true" />
                            {pendingDepsCount} recommended plugin{pendingDepsCount === 1 ? '' : 's'} available
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        {!isDashActive ? (
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={async () => {
                              if (pendingDepsCount > 0) {
                                setDashApprovalModal({ theme: dt, mode: 'activate' });
                                return;
                              }
                              setPreviewDashboardThemeId(null);
                              await kernel.switchDashboardTheme(dt.manifest.id);
                            }}
                            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                          >
                            Activate
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigateView(
                                activeProjectId ? cmsRoutes.project(activeProjectId) : cmsRoutes.admin()
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                          >
                            Open Dashboard
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDashboardThemeId(isPreviewing ? null : dt.manifest.id)
                          }
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                            isPreviewing
                              ? 'border-amber-300 bg-amber-50 text-amber-900'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          {isPreviewing ? 'Stop' : 'Preview'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Configure ${dt.manifest.name}`}
                          onClick={() =>
                            navigateView(
                              activeProjectId
                                ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, dt.manifest.id)
                                : cmsRoutes.dashboardThemeSettings(dt.manifest.id, undefined, {
                                    from: 'dashboard-themes',
                                  })
                            )
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        >
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      {!isFallback && !isDashActive ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Remove ${dt.manifest.name}`}
                          onClick={() => void kernel.removeDashboardThemeFromAccount(dt.manifest.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })() : (
      <>

      {complianceReport ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                SDK Contract Report: <code className="font-mono">{complianceReport.targetId}</code>
              </h2>
              <p className="text-xs text-slate-500">
                Status:{' '}
                <span className={complianceReport.valid ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                  {complianceReport.valid ? 'COMPLIANT' : 'FAILED'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setComplianceReport(null)}
              className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Dismiss
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {complianceReport.items.map((item) => (
              <div key={item.id} className="flex items-start gap-2 text-xs">
                {item.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : item.status === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                )}
                <div>
                  <p className="font-medium text-slate-900">{item.label}</p>
                  <p className="text-slate-600">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-4">
        <div className="text-xs text-slate-600">
          <strong className="tabular-nums text-slate-900">{userThemes.length}</strong>{' '}
          {activeProjectId ? 'themes in this project' : 'themes in your account'} · Active:{' '}
          <code className="font-mono text-slate-900">{snapshot.activeThemeId}</code>
        </div>

        <CatalogSnapshotBar
          kernel={kernel}
          kind="website-theme"
          label="My Themes"
          items={userThemes.map((t) => {
            const meta = kernel.getCatalogThemeEntry(t.manifest.id);
            return themeToSnapshotInput(t, { category: meta?.category, tags: meta?.tags });
          })}
          snapshots={snapshots}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {userThemes.map((theme) => {
            const isActive = snapshot.activeThemeId === theme.manifest.id;
            const catalogMeta = kernel.getCatalogThemeEntry(theme.manifest.id);
            const isCore = theme.manifest.id === 'valdevra-core-theme' || Boolean(catalogMeta?.isCore);
            const themeSnapInput = themeToSnapshotInput(theme, {
              category: catalogMeta?.category,
              tags: catalogMeta?.tags,
            });
            const themeSnapRec = snapshots[buildSnapshotKey('website-theme', theme.manifest.id)];

            return (
              <div
                key={theme.manifest.id}
                className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3 min-w-0">
                  <FeaturedImageBanner
                    kernel={kernel}
                    input={themeSnapInput}
                    snapshotRecord={themeSnapRec}
                    compact
                  />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900">{theme.manifest.name}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">v{theme.manifest.version}</span> ·{' '}
                        {catalogMeta?.category ?? 'Theme'} ·{' '}
                        {isActive ? (
                          <span className="font-semibold text-emerald-700">Active Theme</span>
                        ) : isCore ? (
                          'Core Fallback'
                        ) : (
                          'Ready'
                        )}
                        {externalThemeSet.has(theme.manifest.id) ? (
                          <>
                            {' · '}
                            <span className="font-mono font-semibold text-sky-700">External</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div
                      aria-hidden="true"
                      className="flex items-center gap-1 rounded border border-slate-200 p-1 shrink-0"
                    >
                      <span
                        className="h-4 w-4 rounded-sm border border-black/10"
                        style={{ backgroundColor: theme.tokens.colors.background }}
                      />
                      <span
                        className="h-4 w-4 rounded-sm border border-black/10"
                        style={{ backgroundColor: theme.tokens.colors.accent }}
                      />
                      <span
                        className="h-4 w-4 rounded-sm border border-black/10"
                        style={{ backgroundColor: theme.tokens.colors.text }}
                      />
                    </div>
                  </div>

                  <p className="text-sm text-slate-600">{theme.manifest.description}</p>
                  <p className="text-xs text-slate-500">
                    Author: {theme.manifest.author} · Dark mode: {theme.manifest.supports.darkMode ? 'Yes' : 'No'}
                    {(() => {
                      const presets = getThemePresets(theme.manifest.id);
                      const deps = resolveThemeDependencyStatus(
                        theme.manifest.id,
                        snapshot.enabledPlugins,
                        snapshot.themeLinkedPlugins?.[theme.manifest.id] ?? []
                      );
                      const enabledSet = new Set(snapshot.enabledPlugins);
                      const linkedCount = (snapshot.themeLinkedPlugins?.[theme.manifest.id] ?? []).filter(
                        (id) => enabledSet.has(id)
                      ).length;
                      const parts: string[] = [];
                      if (presets.length > 0) {
                        parts.push(`${presets.length} preset${presets.length === 1 ? '' : 's'}`);
                      }
                      if (deps.requiredMasterIds.length > 0) {
                        parts.push(
                          `${deps.requiredMasterIds.length - deps.missingMasterIds.length}/${deps.requiredMasterIds.length} master${deps.requiredMasterIds.length === 1 ? '' : 's'}`
                        );
                      }
                      if (deps.requiredIds.length > 0) {
                        parts.push(
                          `${deps.activeLinkedIds.length}/${deps.requiredIds.length} required linked`
                        );
                      } else if (linkedCount > 0) {
                        parts.push(`${linkedCount} linked plugin${linkedCount === 1 ? '' : 's'}`);
                      }
                      return parts.length > 0 ? ` · ${parts.join(' · ')}` : '';
                    })()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {!isActive ? (
                      <>
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Activate ${theme.manifest.name}`}
                          onClick={() => void handleActivateTheme(theme.manifest.id)}
                          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          Activate Theme
                        </button>
                        <button
                          type="button"
                          aria-label={`Preview ${theme.manifest.name}`}
                          onClick={() => {
                            const proj = activeProjectId
                              ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
                              : undefined;
                            navigateView(
                              activeProjectId
                                ? resolveProjectPreviewHref(proj, {
                                    previewTheme: theme.manifest.id,
                                    from: 'themes',
                                    fromProjectId: activeProjectId,
                                  })
                                : cmsRoutes.previewTheme(theme.manifest.id, { from: 'themes' })
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Preview
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Preview ${theme.manifest.name} live`}
                        onClick={() => {
                          const proj = activeProjectId
                            ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
                            : undefined;
                          navigateView(
                            activeProjectId
                              ? resolveProjectPreviewHref(proj, {
                                  previewTheme: theme.manifest.id,
                                  from: 'themes',
                                  fromProjectId: activeProjectId,
                                })
                              : cmsRoutes.previewTheme(theme.manifest.id, { from: 'themes' })
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        Preview Live
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label={`Settings for ${theme.manifest.name}`}
                      title={`Configure ${theme.manifest.name} settings`}
                      onClick={() => openThemeSettings(theme.manifest.id)}
                      className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Settings className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      aria-label={`Verify ${theme.manifest.name}`}
                      onClick={() => handleRunCheck(theme)}
                      className="inline-flex min-h-9 sm:min-h-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Verify
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {externalThemeSet.has(theme.manifest.id) ? (
                      <button
                        type="button"
                        aria-label={`Export ${theme.manifest.name} package`}
                        title={`Export ${theme.manifest.name} as .valdevra.json`}
                        onClick={() => handleExportExternalTheme(theme.manifest.id)}
                        className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    {!isCore && !isActive ? (
                      <button
                        type="button"
                        disabled={!canManage}
                        aria-label={
                          activeProjectId
                            ? `Remove ${theme.manifest.name} from project`
                            : `Remove ${theme.manifest.name} from account`
                        }
                        onClick={() =>
                          void (activeProjectId
                            ? kernel.uninstallThemeFromProject(activeProjectId, theme.manifest.id)
                            : externalThemeSet.has(theme.manifest.id)
                              ? kernel.removeExternalPackage('theme', theme.manifest.id)
                              : kernel.removeThemeFromAccount(theme.manifest.id))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {activeProjectId
                          ? 'Remove from Project'
                          : externalThemeSet.has(theme.manifest.id)
                            ? 'Uninstall'
                            : 'Remove'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </>
      )}

      {dashApprovalModal ? (
        <DashboardPluginApprovalModal
          theme={dashApprovalModal.theme}
          mode={dashApprovalModal.mode}
          onClose={() => setDashApprovalModal(null)}
        />
      ) : null}
    </div>
  );
}
