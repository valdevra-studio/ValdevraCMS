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
import {
  activateDashboardThemeWithDependencies,
  activateThemeWithDependencies,
  resolveDashboardThemeDependencies,
} from '@/src/core/themeActivation';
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

function WebsiteThemePreviewMini({
  theme,
  active = false,
}: {
  theme: ValdevraTheme;
  active?: boolean;
}) {
  const c = theme.tokens.colors;
  const surface = c.surface || c.background;
  const border = c.border || 'rgba(15, 23, 42, 0.12)';
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full w-full flex-col overflow-hidden p-2.5 select-none"
      style={{ backgroundColor: c.background, color: c.text }}
    >
      <div
        className="flex items-center justify-between rounded-t border px-2 py-1"
        style={{ backgroundColor: surface, borderColor: border }}
      >
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full opacity-40" style={{ backgroundColor: c.text }} />
          <span className="h-1.5 w-1.5 rounded-full opacity-30" style={{ backgroundColor: c.text }} />
          <span className="h-1.5 w-1.5 rounded-full opacity-20" style={{ backgroundColor: c.text }} />
        </div>
        <span
          className="h-1.5 w-8 rounded-full"
          style={{ backgroundColor: c.accent }}
        />
      </div>
      <div
        className="flex flex-1 flex-col justify-between gap-2 rounded-b border border-t-0 p-2.5"
        style={{ borderColor: border }}
      >
        <div className="space-y-1.5">
          <span
            className="inline-block h-1.5 w-10 rounded-full"
            style={{ backgroundColor: c.accent }}
          />
          <div className="h-2.5 w-4/5 rounded-sm opacity-90" style={{ backgroundColor: c.text }} />
          <div className="h-1.5 w-3/5 rounded-sm opacity-35" style={{ backgroundColor: c.text }} />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <div
            className="h-6 rounded border"
            style={{ backgroundColor: surface, borderColor: border }}
          />
          <div
            className="h-6 rounded border"
            style={{ backgroundColor: surface, borderColor: border }}
          />
        </div>
      </div>
      {active ? (
        <span
          className="absolute bottom-2 right-2 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
        />
      ) : null}
    </div>
  );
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

  const projectBucket = activeProjectId ? snapshot.projectData?.[activeProjectId] : undefined;
  const effectiveActiveThemeId = activeProjectId
    ? (projectBucket?.activeThemeId ?? '')
    : snapshot.activeThemeId;
  const effectiveActiveDashThemeId = activeProjectId
    ? (projectBucket?.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID)
    : (snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID);
  const effectivePrevDashThemeId = activeProjectId
    ? (projectBucket?.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID)
    : (snapshot.previousDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID);

  const handleActivateTheme = async (themeId: string) => {
    await activateThemeWithDependencies(kernel, themeId, {
      projectId: activeProjectId ?? undefined,
    });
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
          <span>Themes ({userThemes.length})</span>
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
        const activeDashId = effectiveActiveDashThemeId;
        const prevDashId = effectivePrevDashThemeId;
        const canRollback = prevDashId !== activeDashId && Boolean(kernel.getDashboardThemeById(prevDashId));
        const installedDashThemes = installedDashIds
          .map((id) => kernel.getDashboardThemeById(id))
          .filter((t): t is NonNullable<typeof t> => Boolean(t));
        const activeDashTheme = installedDashThemes.find((t) => t.manifest.id === activeDashId);
        const inactiveDashThemes = installedDashThemes.filter((t) => t.manifest.id !== activeDashId);
        const scopedEnabledPlugins = projectBucket
          ? projectBucket.enabledPlugins
          : snapshot.enabledPlugins;
        const activeDashLinkedIds = activeDashTheme
          ? projectBucket
            ? (projectBucket.dashboardThemeLinkedPlugins?.[activeDashTheme.manifest.id] ?? [])
            : kernel.getDashboardThemeLinkedPlugins(activeDashTheme.manifest.id)
          : [];
        const activeDashLinkedCount = activeDashLinkedIds.filter((pid) =>
          scopedEnabledPlugins.includes(pid)
        ).length;
        const activeDashPendingDepsCount = activeDashTheme
          ? activeDashTheme.manifest.dependencies.filter((dep) => {
              const exists = Boolean(
                kernel.getPluginById(dep.pluginId) ??
                  kernel.getCatalogPluginEntry(dep.pluginId)?.plugin
              );
              if (!exists) return false;
              return !(
                activeDashLinkedIds.includes(dep.pluginId) &&
                scopedEnabledPlugins.includes(dep.pluginId)
              );
            }).length
          : 0;
        const isActiveDashPreviewing = activeDashTheme
          ? previewDashboardThemeId === activeDashTheme.manifest.id
          : false;

        return (
          <div className="space-y-6">
            {activeDashTheme ? (
              <section
                aria-label="Active dashboard theme"
                data-testid="active-dashboard-theme-spotlight"
                className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-14px_rgba(16,185,129,0.22)] dark:border-slate-700/80 dark:border-l-emerald-500 dark:bg-slate-900"
              >
                <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
                  <div className="w-full sm:w-60 shrink-0">
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={dashboardThemeToSnapshotInput(activeDashTheme)}
                      snapshotRecord={snapshots[buildSnapshotKey('dashboard-theme', activeDashTheme.manifest.id)]}
                      compact
                      showSourceBadge={false}
                      fallback={<DashboardThemePreviewMini theme={activeDashTheme} active fillContainer />}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                        Active Dashboard Theme
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        v{activeDashTheme.manifest.version}
                      </span>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {activeDashTheme.manifest.category}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {activeDashTheme.manifest.name}
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                        {activeDashTheme.manifest.description}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4 dark:border-slate-800">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">ID</dt>
                        <dd className="mt-0.5 truncate font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                          {activeDashTheme.manifest.id}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Layout</dt>
                        <dd className="mt-0.5 font-medium capitalize text-slate-800 dark:text-slate-200">
                          {activeDashTheme.manifest.navStyle}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Density</dt>
                        <dd className="mt-0.5 font-medium capitalize text-slate-800 dark:text-slate-200">
                          {activeDashTheme.manifest.density} · {activeDashTheme.manifest.appearance}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Linked Plugins</dt>
                        <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                          {activeDashLinkedCount > 0 ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {activeDashLinkedCount} active
                            </span>
                          ) : (
                            <span className="text-slate-500">None</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigateView(
                          activeProjectId ? cmsRoutes.project(activeProjectId) : cmsRoutes.admin()
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 whitespace-nowrap cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                    >
                      Open Dashboard
                    </button>
                    <button
                      type="button"
                      aria-label={`Configure ${activeDashTheme.manifest.name}`}
                      onClick={() =>
                        navigateView(
                          activeProjectId
                            ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, activeDashTheme.manifest.id)
                            : cmsRoutes.dashboardThemeSettings(activeDashTheme.manifest.id, undefined, {
                                from: 'dashboard-themes',
                              })
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      Customize
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDashboardThemeId(isActiveDashPreviewing ? null : activeDashTheme.manifest.id)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        isActiveDashPreviewing
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      {isActiveDashPreviewing ? 'Stop' : 'Preview'}
                    </button>
                    {activeDashPendingDepsCount > 0 ? (
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() =>
                          setDashApprovalModal({ theme: activeDashTheme, mode: 'install-only' })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                        {activeDashPendingDepsCount} recommended plugin{activeDashPendingDepsCount === 1 ? '' : 's'}
                      </button>
                    ) : null}
                  </div>
                  {canRollback ? (
                    <button
                      type="button"
                      disabled={!canManage}
                      onClick={() =>
                        void (activeProjectId
                          ? kernel.rollbackDashboardThemeInProject(activeProjectId)
                          : kernel.rollbackDashboardTheme())
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Roll back to {kernel.getDashboardThemeById(prevDashId)?.manifest.name ?? prevDashId}
                    </button>
                  ) : null}
                </div>
              </section>
            ) : null}

            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Installed Library
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {inactiveDashThemes.length}
                    </span>{' '}
                    inactive dashboard theme{inactiveDashThemes.length === 1 ? '' : 's'} ready to switch to ·{' '}
                    <span className="tabular-nums">{installedDashThemes.length}</span> total installed
                  </p>
                </div>
              </div>

              <CatalogSnapshotBar
                kernel={kernel}
                kind="dashboard-theme"
                label="My Dashboard Themes"
                items={installedDashThemes.map((dt) => dashboardThemeToSnapshotInput(dt))}
                snapshots={snapshots}
              />

              {inactiveDashThemes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center space-y-3 dark:border-slate-700 dark:bg-slate-900/40">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Your active dashboard theme is the only one installed right now.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Browse the Dashboard Theme Catalog to install additional administration workspaces.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigateView(
                        activeProjectId
                          ? cmsRoutes.projectCatalog(activeProjectId, 'dashboard-themes')
                          : cmsRoutes.catalog('dashboard-themes')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse Dashboard Themes
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {inactiveDashThemes.map((dt) => {
                    const dashSnapInput = dashboardThemeToSnapshotInput(dt);
                    const dashSnapRec = snapshots[buildSnapshotKey('dashboard-theme', dt.manifest.id)];
                    const isFallback = Boolean(dt.manifest.isCoreFallback || dt.manifest.id === DEFAULT_DASHBOARD_THEME_ID);
                    const isPreviewing = previewDashboardThemeId === dt.manifest.id;
                    const linkedCount = (
                      projectBucket
                        ? (projectBucket.dashboardThemeLinkedPlugins?.[dt.manifest.id] ?? [])
                        : kernel.getDashboardThemeLinkedPlugins(dt.manifest.id)
                    ).filter((pid) => scopedEnabledPlugins.includes(pid)).length;
                    const dashDeps = resolveDashboardThemeDependencies(
                      kernel,
                      dt.manifest.id,
                      activeProjectId ? { projectId: activeProjectId } : undefined
                    );
                    const pendingRequiredCount = dashDeps.missingRequiredIds.length;
                    const pendingOptionalCount = dashDeps.missingOptionalIds.length;
                    const pendingDepsCount = pendingRequiredCount + pendingOptionalCount;

                    return (
                      <div
                        key={dt.manifest.id}
                        data-testid={`installed-dashboard-theme-${dt.manifest.id}`}
                        className="group min-w-0 rounded-xl border border-slate-200/90 bg-white shadow-sm transition-all hover:border-slate-300 hover:shadow-md flex flex-col justify-between overflow-hidden dark:border-slate-700/80 dark:bg-slate-900"
                      >
                        <div className="p-4 sm:p-5 space-y-3.5">
                          <FeaturedImageBanner
                            kernel={kernel}
                            input={dashSnapInput}
                            snapshotRecord={dashSnapRec}
                            compact
                            fallback={<DashboardThemePreviewMini theme={dt} active={false} fillContainer />}
                          />
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                                {dt.manifest.name}
                              </h3>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                v{dt.manifest.version}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {dt.manifest.category} · {isFallback ? 'Safe Mode Fallback' : 'Available'}
                              {linkedCount > 0 ? ` · ${linkedCount} linked plugin${linkedCount === 1 ? '' : 's'}` : ''}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                              {dt.manifest.description}
                            </p>
                            <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              {dt.manifest.navStyle} · {dt.manifest.density} · {dt.manifest.appearance}
                            </p>
                            {pendingDepsCount > 0 ? (
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() =>
                                  setDashApprovalModal({ theme: dt, mode: 'activate' })
                                }
                                className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
                              >
                                <Plug className="h-3 w-3" aria-hidden="true" />
                                {pendingRequiredCount > 0
                                  ? `${pendingRequiredCount} required engine${pendingRequiredCount === 1 ? '' : 's'}${pendingOptionalCount > 0 ? ` + ${pendingOptionalCount} optional` : ''}`
                                  : `${pendingOptionalCount} recommended plugin${pendingOptionalCount === 1 ? '' : 's'} available`}
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-800/30">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={async () => {
                                if (pendingDepsCount > 0) {
                                  setDashApprovalModal({ theme: dt, mode: 'activate' });
                                  return;
                                }
                                setPreviewDashboardThemeId(null);
                                await activateDashboardThemeWithDependencies(kernel, dt.manifest.id, {
                                  projectId: activeProjectId ?? undefined,
                                });
                              }}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                            >
                              Activate
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDashboardThemeId(isPreviewing ? null : dt.manifest.id)
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                                isPreviewing
                                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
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
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Settings className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          {!isFallback ? (
                            <button
                              type="button"
                              disabled={!canManage}
                              aria-label={`Remove ${dt.manifest.name}`}
                              onClick={() => void kernel.removeDashboardThemeFromAccount(dt.manifest.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
              )}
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

      <div className="space-y-6">
        {(() => {
          const activeTheme = userThemes.find((t) => t.manifest.id === effectiveActiveThemeId);
          if (!activeTheme) return null;
          const activeMeta = kernel.getCatalogThemeEntry(activeTheme.manifest.id);
          const activePresets = getThemePresets(activeTheme.manifest.id);
          const scopedEnabledList = projectBucket ? projectBucket.enabledPlugins : snapshot.enabledPlugins;
          const scopedThemeLinks = projectBucket
            ? (projectBucket.themeLinkedPlugins?.[activeTheme.manifest.id] ?? [])
            : (snapshot.themeLinkedPlugins?.[activeTheme.manifest.id] ?? []);
          const activeDeps = resolveThemeDependencyStatus(
            activeTheme.manifest.id,
            scopedEnabledList,
            scopedThemeLinks
          );
          const enabledSet = new Set(scopedEnabledList);
          const activeLinkedPlugins = scopedThemeLinks.filter((id) => enabledSet.has(id));
          const activeSnapInput = themeToSnapshotInput(activeTheme, {
            category: activeMeta?.category,
            tags: activeMeta?.tags,
          });
          const activeSnapRec = snapshots[buildSnapshotKey('website-theme', activeTheme.manifest.id)];
          const isActiveExternal = externalThemeSet.has(activeTheme.manifest.id);

          return (
            <section
              aria-label="Active website theme"
              data-testid="active-theme-spotlight"
              className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-emerald-500 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-14px_rgba(16,185,129,0.22)] dark:border-slate-700/80 dark:border-l-emerald-500 dark:bg-slate-900"
            >
              <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
                <div className="w-full sm:w-60 shrink-0">
                  <FeaturedImageBanner
                    kernel={kernel}
                    input={activeSnapInput}
                    snapshotRecord={activeSnapRec}
                    compact
                    showSourceBadge={false}
                    fallback={<WebsiteThemePreviewMini theme={activeTheme} active />}
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                      Active Theme
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      v{activeTheme.manifest.version}
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {activeMeta?.category ?? 'Theme'}
                    </span>
                    {isActiveExternal ? (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20">
                        External
                      </span>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                      {activeTheme.manifest.name}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                      {activeTheme.manifest.description}
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3 xl:grid-cols-5 dark:border-slate-800">
                    <div className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">ID</dt>
                      <dd className="mt-0.5 truncate font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                        {activeTheme.manifest.id}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Author</dt>
                      <dd className="mt-0.5 truncate font-medium text-slate-800 dark:text-slate-200">
                        {activeTheme.manifest.author}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Dark Mode</dt>
                      <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                        {activeTheme.manifest.supports.darkMode ? 'Supported' : 'Light only'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Plugins &amp; Presets</dt>
                      <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                        {activeDeps.requiredIds.length > 0
                          ? `${activeDeps.activeLinkedIds.length}/${activeDeps.requiredIds.length} required`
                          : activeLinkedPlugins.length > 0
                            ? `${activeLinkedPlugins.length} linked`
                            : activePresets.length > 0
                              ? `${activePresets.length} preset${activePresets.length === 1 ? '' : 's'}`
                              : 'Standalone'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Palette</dt>
                      <dd className="mt-0.5">
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-sm border border-black/10"
                            style={{ backgroundColor: activeTheme.tokens.colors.background }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-sm border border-black/10"
                            style={{ backgroundColor: activeTheme.tokens.colors.accent }}
                          />
                          <span
                            className="h-3.5 w-3.5 rounded-sm border border-black/10"
                            style={{ backgroundColor: activeTheme.tokens.colors.text }}
                          />
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Preview ${activeTheme.manifest.name} live`}
                    onClick={() => {
                      const proj = activeProjectId
                        ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
                        : undefined;
                      navigateView(
                        activeProjectId
                          ? resolveProjectPreviewHref(proj, {
                              previewTheme: activeTheme.manifest.id,
                              from: 'themes',
                              fromProjectId: activeProjectId,
                            })
                          : cmsRoutes.previewTheme(activeTheme.manifest.id, { from: 'themes' })
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 whitespace-nowrap cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    Preview Live
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Settings for ${activeTheme.manifest.name}`}
                    onClick={() => openThemeSettings(activeTheme.manifest.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    Settings
                  </button>
                  <button
                    type="button"
                    aria-label={`Verify ${activeTheme.manifest.name}`}
                    onClick={() => handleRunCheck(activeTheme)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verify
                  </button>
                </div>

                {isActiveExternal ? (
                  <button
                    type="button"
                    aria-label={`Export ${activeTheme.manifest.name} package`}
                    title={`Export ${activeTheme.manifest.name} as .valdevra.json`}
                    onClick={() => handleExportExternalTheme(activeTheme.manifest.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export
                  </button>
                ) : null}
              </div>
            </section>
          );
        })()}

        {(() => {
          const inactiveThemes = userThemes.filter((t) => t.manifest.id !== effectiveActiveThemeId);
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Installed Library
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {inactiveThemes.length}
                    </span>{' '}
                    inactive theme{inactiveThemes.length === 1 ? '' : 's'} ready to activate ·{' '}
                    <span className="tabular-nums">{userThemes.length}</span> total{' '}
                    {activeProjectId ? 'in this project' : 'in your account'}
                  </p>
                </div>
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

              {inactiveThemes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center space-y-3 dark:border-slate-700 dark:bg-slate-900/40">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Your active theme is the only theme installed right now.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Install more themes from the Theme Catalog to preview and switch designs anytime.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigateView(
                        activeProjectId
                          ? cmsRoutes.projectCatalog(activeProjectId, 'themes')
                          : cmsRoutes.catalog('themes')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Browse Theme Catalog
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {inactiveThemes.map((theme) => {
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
                        className="group min-w-0 rounded-xl border border-slate-200/90 bg-white shadow-sm transition-all hover:border-slate-300 hover:shadow-md flex flex-col justify-between overflow-hidden dark:border-slate-700/80 dark:bg-slate-900"
                      >
                        <div className="p-4 sm:p-5 space-y-3.5 min-w-0">
                          <FeaturedImageBanner
                            kernel={kernel}
                            input={themeSnapInput}
                            snapshotRecord={themeSnapRec}
                            compact
                            fallback={<WebsiteThemePreviewMini theme={theme} />}
                          />

                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                                {theme.manifest.name}
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                                <span className="font-mono">v{theme.manifest.version}</span> ·{' '}
                                {catalogMeta?.category ?? 'Theme'} ·{' '}
                                {isCore ? 'Core Fallback' : 'Ready'}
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
                              className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 shrink-0 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-sm border border-black/10"
                                style={{ backgroundColor: theme.tokens.colors.background }}
                              />
                              <span
                                className="h-3.5 w-3.5 rounded-sm border border-black/10"
                                style={{ backgroundColor: theme.tokens.colors.accent }}
                              />
                              <span
                                className="h-3.5 w-3.5 rounded-sm border border-black/10"
                                style={{ backgroundColor: theme.tokens.colors.text }}
                              />
                            </div>
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                            {theme.manifest.description}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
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

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-800/30">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={!canManage}
                              aria-label={`Activate ${theme.manifest.name}`}
                              onClick={() => void handleActivateTheme(theme.manifest.id)}
                              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Preview
                            </button>
                            <button
                              type="button"
                              aria-label={`Settings for ${theme.manifest.name}`}
                              title={`Configure ${theme.manifest.name} settings`}
                              onClick={() => openThemeSettings(theme.manifest.id)}
                              className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <Settings className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Verify ${theme.manifest.name}`}
                              onClick={() => handleRunCheck(theme)}
                              className="inline-flex min-h-9 sm:min-h-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                                className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <Download className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ) : null}
                            {!isCore ? (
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
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
              )}
            </div>
          );
        })()}
      </div>
      </>
      )}

      {dashApprovalModal ? (
        <DashboardPluginApprovalModal
          theme={dashApprovalModal.theme}
          projectId={activeProjectId ?? undefined}
          mode={dashApprovalModal.mode}
          onClose={() => setDashApprovalModal(null)}
        />
      ) : null}
    </div>
  );
}
