import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Palette,
  Plug,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Store,
} from '@/src/valdevra/iconsReact';
import type {
  ValdevraDashboardAppearance,
  ValdevraDashboardDensity,
  ValdevraDashboardNavStyle,
  ValdevraDashboardTheme,
  ValdevraDashboardThemeConfig,
  ValdevraDashboardWidgetLayoutItem,
} from '@cmsvaldevra/sdk';
import {
  CORE_DASHBOARD_WIDGET_REGISTRY,
  DEFAULT_DASHBOARD_THEME_ID,
} from '@/src/catalog/dashboardThemesCatalog';
import { DASHBOARD_PLUGIN_CATALOG_META } from '@/src/catalog/dashboardPluginsCatalog';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveProjectBackTarget } from '@/src/core/routes';
import {
  autoCaptureComponentFeaturedImage,
  getSnapshotActionVisibility,
} from '@/src/core/componentSnapshots';
import { useValdevraStore } from '@/src/core/store';
import {
  activateDashboardThemeWithDependencies,
  resolveDashboardThemeDependencies,
} from '@/src/core/themeActivation';
import { DashboardThemePreviewMini } from './DashboardThemePreviewMini';
import { DashboardPluginApprovalModal } from './DashboardPluginApprovalModal';
import { DashboardThemePluginSettingsPanel } from './DashboardThemePluginSettingsPanel';
import { AI_WEB_BUILDER_PRO_THEME_ID } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/manifest';
import { ThemeCustomizationPanel } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/components/ThemeCustomizationPanel';

type ConfigSectionId = 'themes' | 'appearance' | 'widgets' | 'plugins' | 'advanced';

const SECTIONS: { id: ConfigSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'themes', label: 'Themes & Preview', icon: Palette },
  { id: 'appearance', label: 'Layout & Style', icon: Sliders },
  { id: 'widgets', label: 'Widgets & Home', icon: LayoutGrid },
  { id: 'plugins', label: 'Dashboard Plugins', icon: Plug },
  { id: 'advanced', label: 'Recovery & Info', icon: ShieldCheck },
];

const NAV_STYLE_LABELS: Record<ValdevraDashboardNavStyle, string> = {
  'sidebar-classic': 'Classic Accordion Sidebar',
  'dual-rail': 'Enterprise Dual Rail',
  'sidebar-compact': 'Compact Icon Rail',
  'top-nav': 'Horizontal Top Navigation',
  'command-console': 'Command Console Rail',
};

const DENSITY_LABELS: Record<ValdevraDashboardDensity, string> = {
  compact: 'Compact (high density)',
  comfortable: 'Comfortable (balanced)',
  spacious: 'Spacious (editorial calm)',
};

interface DashboardThemeSettingsPageProps {
  themeId?: string;
  sectionId?: string;
  source?: 'active' | 'library' | 'catalog';
}

export function DashboardThemeSettingsPage({
  themeId,
  sectionId,
  source = 'active',
}: DashboardThemeSettingsPageProps) {
  const { kernel, snapshot, activeProjectId, previewDashboardThemeId, setPreviewDashboardThemeId } =
    useValdevraStore();
  const navSearch = useValdevraSearch();
  const query = useMemo(() => parseQueryString(navSearch), [navSearch]);
  const [busyPluginId, setBusyPluginId] = useState<string | null>(null);
  const [expandedPluginId, setExpandedPluginId] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [approvalModal, setApprovalModal] = useState<{
    theme: ValdevraDashboardTheme;
    mode: 'activate' | 'install-only';
  } | null>(null);

  if (!kernel || !snapshot) return null;

  const canManage = kernel.can('settings:write');
  const activeProjectBucket = activeProjectId ? snapshot.projectData?.[activeProjectId] : undefined;
  const activeId = activeProjectId
    ? (activeProjectBucket?.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID)
    : (snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID);
  const targetId = themeId || activeId;
  const targetTheme = kernel.getDashboardThemeById(targetId) ?? kernel.getActiveDashboardTheme();
  const resolvedId = targetTheme.manifest.id;
  const isActive = resolvedId === activeId;
  const isInstalled = kernel.getUserDashboardThemeIds().includes(resolvedId);
  const isPreviewingThis = previewDashboardThemeId === resolvedId;

  const linkedPluginIds = new Set(
    activeProjectBucket
      ? (activeProjectBucket.dashboardThemeLinkedPlugins?.[resolvedId] ?? [])
      : kernel.getDashboardThemeLinkedPlugins(resolvedId)
  );
  const enabledPluginSet = new Set(
    activeProjectBucket ? activeProjectBucket.enabledPlugins : snapshot.enabledPlugins
  );

  const linkedPluginTabs = Array.from(linkedPluginIds)
    .filter((pid) => enabledPluginSet.has(pid))
    .map((pid) => {
      const pluginObj = kernel.getPluginById(pid) ?? kernel.getCatalogPluginEntry(pid)?.plugin;
      if (!pluginObj) return null;
      return {
        pluginId: pid,
        sectionKey: `plugin:${pid}`,
        label: pluginObj.manifest.name,
        hasSettings: Boolean(kernel.getPluginSettingsConfig(pid)),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const activePluginTab =
    sectionId && sectionId.startsWith('plugin:')
      ? linkedPluginTabs.find((t) => t.sectionKey === sectionId) ?? null
      : null;

  const validSection: ConfigSectionId | null = activePluginTab
    ? null
    : sectionId && SECTIONS.some((s) => s.id === sectionId)
      ? (sectionId as ConfigSectionId)
      : 'themes';

  const backTarget = resolveProjectBackTarget(
    query.from,
    activeProjectId,
    activeProjectId
      ? source === 'catalog'
        ? { label: 'Dashboard Theme Catalog', href: cmsRoutes.projectCatalog(activeProjectId, 'dashboard-themes') }
        : source === 'library'
          ? { label: 'Dashboard Themes', href: cmsRoutes.projectDashboardThemes(activeProjectId) }
          : { label: 'Project Overview', href: cmsRoutes.project(activeProjectId) }
      : source === 'catalog'
        ? { label: 'Dashboard Theme Catalog', href: cmsRoutes.catalog('dashboard-themes') }
        : source === 'library'
          ? { label: 'My Dashboard Themes', href: cmsRoutes.dashboardThemes() }
          : { label: 'Dashboard', href: cmsRoutes.admin() }
  );

  const navigateSection = (sec: string) => {
    const target = activeProjectId
      ? source === 'catalog'
        ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, resolvedId, sec)
        : source === 'library'
          ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, resolvedId, sec)
          : cmsRoutes.projectDashboardTheme(activeProjectId, sec)
      : source === 'catalog'
        ? cmsRoutes.catalogDashboardTheme(resolvedId, sec, { from: 'catalog-dashboard-themes' })
        : source === 'library'
          ? cmsRoutes.dashboardThemeSettings(resolvedId, sec, { from: 'dashboard-themes' })
          : cmsRoutes.dashboardTheme(sec);
    navigateWithValdevra(target, { replace: true });
  };

  const getPendingDepsForTheme = (themeObj: ValdevraDashboardTheme) => {
    const tLinked = new Set(
      activeProjectBucket
        ? (activeProjectBucket.dashboardThemeLinkedPlugins?.[themeObj.manifest.id] ?? [])
        : kernel.getDashboardThemeLinkedPlugins(themeObj.manifest.id)
    );
    return themeObj.manifest.dependencies.filter((dep) => {
      const exists = Boolean(
        kernel.getPluginById(dep.pluginId) ?? kernel.getCatalogPluginEntry(dep.pluginId)?.plugin
      );
      if (!exists) return false;
      return !(tLinked.has(dep.pluginId) && enabledPluginSet.has(dep.pluginId));
    });
  };

  const requestThemeActivation = async (themeObj: ValdevraDashboardTheme, redirectToActive?: boolean) => {
    const resolvedDeps = resolveDashboardThemeDependencies(
      kernel,
      themeObj.manifest.id,
      activeProjectId ? { projectId: activeProjectId } : undefined
    );
    const pending = getPendingDepsForTheme(themeObj);
    if (
      resolvedDeps.missingRequiredIds.length > 0 ||
      resolvedDeps.missingOptionalIds.length > 0 ||
      pending.length > 0
    ) {
      setApprovalModal({ theme: themeObj, mode: 'activate' });
      return;
    }
    setPreviewDashboardThemeId(null);
    await activateDashboardThemeWithDependencies(kernel, themeObj.manifest.id, {
      projectId: activeProjectId ?? undefined,
    });
    if (redirectToActive) {
      navigateWithValdevra(
        activeProjectId
          ? cmsRoutes.projectDashboardTheme(activeProjectId, 'themes')
          : cmsRoutes.dashboardTheme('themes')
      );
    }
  };

  const pendingDepsForTarget = getPendingDepsForTheme(targetTheme);

  const cfg = activeProjectId
    ? kernel.getProjectDashboardThemeConfig(activeProjectId, resolvedId)
    : kernel.getDashboardThemeConfig(resolvedId);
  const prefs = kernel.getDashboardPreferences(resolvedId);
  const allThemes = kernel.getAllDashboardThemes();
  const prevDashId = activeProjectId
    ? (activeProjectBucket?.previousDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID)
    : snapshot.previousDashboardThemeId;
  const previousTheme = kernel.getDashboardThemeById(prevDashId);

  const patchConfig = async (patch: Partial<ValdevraDashboardThemeConfig>) => {
    setConfigError(null);
    try {
      if (activeProjectId) {
        await kernel.configureDashboardThemeInProject(activeProjectId, resolvedId, patch);
      } else {
        await kernel.updateDashboardThemeConfig(resolvedId, patch);
      }
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Unable to save dashboard theme settings.');
    }
  };

  const updateWidgetOrder = async (next: ValdevraDashboardWidgetLayoutItem[]) => {
    await kernel.updateDashboardPreferences(resolvedId, {
      ...prefs,
      widgetOrder: next,
    });
  };

  const moveWidget = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= prefs.widgetOrder.length) return;
    const copy = [...prefs.widgetOrder];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(nextIdx, 0, item);
    void updateWidgetOrder(copy);
  };

  const toggleWidgetVisible = (index: number) => {
    const copy = prefs.widgetOrder.map((w, i) =>
      i === index ? { ...w, visible: !w.visible } : w
    );
    void updateWidgetOrder(copy);
  };

  const toggleWidgetSize = (index: number) => {
    const copy = prefs.widgetOrder.map((w, i) =>
      i === index ? { ...w, size: w.size === 'full' ? ('half' as const) : ('full' as const) } : w
    );
    void updateWidgetOrder(copy);
  };

  const compatiblePlugins = DASHBOARD_PLUGIN_CATALOG_META.filter(
    (meta) =>
      meta.compatibleDashboardTypes.includes(targetTheme.manifest.homePreset) ||
      targetTheme.manifest.dependencies.some((d) => d.pluginId === meta.pluginId)
  );

  const otherPlugins = DASHBOARD_PLUGIN_CATALOG_META.filter(
    (meta) => !compatiblePlugins.some((c) => c.pluginId === meta.pluginId)
  );

  const renderPluginCard = (meta: (typeof DASHBOARD_PLUGIN_CATALOG_META)[number]) => {
    const pluginObj =
      kernel.getPluginById(meta.pluginId) ?? kernel.getCatalogPluginEntry(meta.pluginId)?.plugin;
    if (!pluginObj) return null;
    const isEnabled = enabledPluginSet.has(meta.pluginId);
    const isLinked = linkedPluginIds.has(meta.pluginId) && isEnabled;
    const depMeta = targetTheme.manifest.dependencies.find((d) => d.pluginId === meta.pluginId);
    const isBusy = busyPluginId === meta.pluginId;
    const hasSettings = Boolean(kernel.getPluginSettingsConfig(meta.pluginId));
    const isExpanded = expandedPluginId === meta.pluginId;

    return (
      <div
        key={meta.pluginId}
        className={`rounded-lg border p-4 space-y-3 min-w-0 ${
          isLinked ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-900">{pluginObj.manifest.name}</h4>
              <span className="font-mono text-[10px] text-slate-500">
                v{pluginObj.manifest.version}
              </span>
              {depMeta?.required ? (
                <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  Required
                </span>
              ) : depMeta ? (
                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  Recommended
                </span>
              ) : null}
              {isLinked ? (
                <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Installed in Theme
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-600">{depMeta?.reason ?? meta.summary}</p>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {pluginObj.manifest.permissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {isLinked ? (
              <>
                {hasSettings ? (
                  <button
                    type="button"
                    onClick={() => setExpandedPluginId(isExpanded ? null : meta.pluginId)}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap"
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {isExpanded ? 'Hide Settings' : 'Settings Here'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => navigateSection(`plugin:${meta.pluginId}`)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Open Tab
                </button>
                <button
                  type="button"
                  disabled={!canManage || isBusy}
                  onClick={async () => {
                    setBusyPluginId(meta.pluginId);
                    try {
                      await kernel.unlinkPluginFromDashboardTheme(resolvedId, meta.pluginId, {
                        deactivate: true,
                      });
                      if (expandedPluginId === meta.pluginId) setExpandedPluginId(null);
                    } finally {
                      setBusyPluginId(null);
                    }
                  }}
                  className="rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {isBusy ? 'Removing...' : 'Deactivate'}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!canManage || isBusy}
                onClick={async () => {
                  setBusyPluginId(meta.pluginId);
                  try {
                    const ok = await kernel.activatePluginFromDashboardTheme(resolvedId, meta.pluginId);
                    if (ok && hasSettings) setExpandedPluginId(meta.pluginId);
                  } finally {
                    setBusyPluginId(null);
                  }
                }}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
              >
                {isBusy ? 'Enabling...' : isEnabled ? 'Link to Dashboard' : 'Approve & Activate'}
              </button>
            )}
          </div>
        </div>

        {isLinked && isExpanded ? (
          <DashboardThemePluginSettingsPanel
            dashboardThemeId={resolvedId}
            pluginId={meta.pluginId}
            canManage={canManage}
            compact
            onUnlinked={() => setExpandedPluginId(null)}
          />
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <button
            type="button"
            onClick={() => navigateWithValdevra(backTarget.href)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {backTarget.label}
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Dashboard Theme: {targetTheme.manifest.name}
            </h1>
            {isActive ? (
              <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                Active
              </span>
            ) : null}
          </div>
          <p className="text-sm text-slate-600 max-w-3xl">
            {targetTheme.manifest.description} Public storefront themes are unaffected by dashboard theme settings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewDashboardThemeId(isPreviewingThis ? null : resolvedId)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold whitespace-nowrap ${
              isPreviewingThis
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {isPreviewingThis ? 'Exit Preview' : 'Live Preview'}
          </button>

          {!isInstalled ? (
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void kernel.addDashboardThemeToAccount(resolvedId)}
              className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              Install Theme
            </button>
          ) : !isActive ? (
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void requestThemeActivation(targetTheme)}
              className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              Activate Theme
            </button>
          ) : null}

          {getSnapshotActionVisibility(kernel, snapshot).showSettingsCaptureButtons ? (
            <button
              type="button"
              onClick={() =>
                void autoCaptureComponentFeaturedImage(kernel, {
                  kind: 'dashboard-theme',
                  id: resolvedId,
                  title: targetTheme.manifest.name,
                  description: targetTheme.manifest.description,
                  version: targetTheme.manifest.version,
                  navStyle: targetTheme.manifest.navStyle,
                  appearance: targetTheme.manifest.appearance,
                  palette: {
                    background: targetTheme.tokens.colors.background,
                    surface: targetTheme.tokens.colors.surface,
                    surfaceMuted: targetTheme.tokens.colors.surfaceMuted,
                    text: targetTheme.tokens.colors.text,
                    textMuted: targetTheme.tokens.colors.textMuted,
                    border: targetTheme.tokens.colors.border,
                    accent: targetTheme.tokens.colors.accent,
                    accentText: targetTheme.tokens.colors.accentText,
                    cardRadius: targetTheme.tokens.radii.card,
                  },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Capture Screenshot
            </button>
          ) : null}

          <button
            type="button"
            onClick={() =>
              navigateWithValdevra(
                activeProjectId
                  ? cmsRoutes.projectCatalog(activeProjectId, 'dashboard-themes')
                  : cmsRoutes.catalog('dashboard-themes')
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            Catalog
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Section Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard theme settings sections"
        className="valdevra-scroll-strip flex flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
      >
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = validSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => navigateSection(sec.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{sec.label}</span>
            </button>
          );
        })}

        {linkedPluginTabs.length > 0 ? (
          <>
            <span className="h-5 w-px bg-slate-300 mx-1 shrink-0" aria-hidden="true" />
            {linkedPluginTabs.map((pt) => {
              const active = activePluginTab?.pluginId === pt.pluginId;
              return (
                <button
                  key={pt.sectionKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigateSection(pt.sectionKey)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-50 text-emerald-900 shadow-sm ring-1 ring-emerald-300'
                      : 'text-emerald-800/80 hover:bg-white/60 hover:text-emerald-950'
                  }`}
                >
                  <Plug className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{pt.label}</span>
                </button>
              );
            })}
          </>
        ) : null}
      </div>

      {configError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {configError}
        </div>
      ) : null}

      {/* Section 1: Themes & Preview */}
      {validSection === 'themes' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {allThemes.map((t) => {
              const tActive = t.manifest.id === activeId;
              const tInstalled = kernel.getUserDashboardThemeIds().includes(t.manifest.id);
              const tSelected = t.manifest.id === resolvedId;
              return (
                <div
                  key={t.manifest.id}
                  className={`rounded-lg border bg-white p-4 flex flex-col justify-between gap-3 ${
                    tSelected ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <DashboardThemePreviewMini theme={t} active={tActive} />
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{t.manifest.name}</h3>
                        <span className="font-mono text-[10px] text-slate-500">
                          v{t.manifest.version}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                        {t.manifest.description}
                      </p>
                      <p className="mt-1.5 font-mono text-[10px] text-slate-500">
                        {t.manifest.homePreset} · {t.manifest.density} · {t.manifest.appearance}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDashboardThemeId(
                          previewDashboardThemeId === t.manifest.id ? null : t.manifest.id
                        )
                      }
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {previewDashboardThemeId === t.manifest.id ? 'Stop Preview' : 'Preview'}
                    </button>
                    {!tActive ? (
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => void requestThemeActivation(t, true)}
                        className="rounded bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        {tInstalled ? 'Activate' : 'Install & Activate'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 px-1">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Active
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        navigateWithValdevra(
                          activeProjectId
                            ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, t.manifest.id, 'appearance')
                            : cmsRoutes.dashboardThemeSettings(t.manifest.id, 'appearance', {
                                from: 'dashboard-theme',
                              })
                        )
                      }
                      className="ml-auto text-xs font-medium text-blue-700 hover:underline"
                    >
                      Configure
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Section 2: Appearance & Layout */}
      {validSection === 'appearance' ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Navigation Style</span>
              <select
                disabled={!canManage}
                value={cfg.navStyleOverride}
                onChange={(e) =>
                  void patchConfig({
                    navStyleOverride: e.target.value as 'default' | ValdevraDashboardNavStyle,
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="default">
                  Theme Default ({NAV_STYLE_LABELS[targetTheme.manifest.navStyle]})
                </option>
                {(Object.keys(NAV_STYLE_LABELS) as ValdevraDashboardNavStyle[]).map((style) => (
                  <option key={style} value={style}>
                    {NAV_STYLE_LABELS[style]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Color Mode</span>
              <select
                disabled={!canManage}
                value={cfg.appearanceOverride}
                onChange={(e) =>
                  void patchConfig({
                    appearanceOverride: e.target.value as 'default' | ValdevraDashboardAppearance,
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="default">
                  Theme Default ({targetTheme.manifest.appearance})
                </option>
                <option value="light">Light Mode</option>
                <option value="dark">Dark Mode (WCAG AA Console)</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Interface Density</span>
              <select
                disabled={!canManage}
                value={cfg.densityOverride}
                onChange={(e) =>
                  void patchConfig({
                    densityOverride: e.target.value as 'default' | ValdevraDashboardDensity,
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="default">
                  Theme Default ({DENSITY_LABELS[targetTheme.manifest.density]})
                </option>
                {(Object.keys(DENSITY_LABELS) as ValdevraDashboardDensity[]).map((d) => (
                  <option key={d} value={d}>
                    {DENSITY_LABELS[d]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Corner Radius</span>
              <select
                disabled={!canManage}
                value={cfg.cornerRadius}
                onChange={(e) =>
                  void patchConfig({
                    cornerRadius: e.target.value as 'sharp' | 'rounded' | 'soft',
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="sharp">Sharp (4px enterprise)</option>
                <option value="rounded">Rounded (8px balanced)</option>
                <option value="soft">Soft (12px editorial)</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Accent Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={!canManage}
                  value={cfg.accentColor.startsWith('#') ? cfg.accentColor : '#0f172a'}
                  onChange={(e) => void patchConfig({ accentColor: e.target.value })}
                  className="h-9 w-12 rounded border border-slate-300 bg-white p-0.5 cursor-pointer"
                />
                <input
                  type="text"
                  disabled={!canManage}
                  value={cfg.accentColor}
                  onChange={(e) => void patchConfig({ accentColor: e.target.value })}
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                />
              </div>
            </label>

            <label className="block space-y-1.5 text-xs font-medium text-slate-700">
              <span>Dashboard Welcome Subtitle</span>
              <input
                type="text"
                disabled={!canManage}
                value={cfg.welcomeMessage}
                onChange={(e) => void patchConfig({ welcomeMessage: e.target.value })}
                placeholder="Optional subtitle shown under overview title..."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            {(
              [
                { key: 'showBreadcrumbs', label: 'Show header breadcrumbs' },
                { key: 'showQuickStats', label: 'Show KPI summary strip' },
                { key: 'showRecoveryBanner', label: 'Show Safe Mode recovery bar' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.key}
                className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={Boolean(cfg[opt.key])}
                  onChange={(e) => void patchConfig({ [opt.key]: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              Changes save immediately and apply only to the administration surface.
            </p>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void kernel.resetDashboardThemeConfig(resolvedId)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Theme Defaults
            </button>
          </div>
          {resolvedId === AI_WEB_BUILDER_PRO_THEME_ID ? <ThemeCustomizationPanel /> : null}
        </div>
      ) : null}

      {/* Section 3: Widgets & Home Composition */}
      {validSection === 'widgets' ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Dashboard Homepage Widgets & Order
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Reorder, toggle visibility, and resize real core dashboard widgets for{' '}
                <strong>{targetTheme.manifest.name}</strong>.
              </p>
            </div>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => void kernel.resetDashboardPreferences(resolvedId)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 self-start"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore Default Layout
            </button>
          </div>

          <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {prefs.widgetOrder.map((item, idx) => {
              const desc = CORE_DASHBOARD_WIDGET_REGISTRY.find((w) => w.id === item.id);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                      <p
                        className={`text-sm font-semibold ${
                          item.visible ? 'text-slate-900' : 'text-slate-400 line-through'
                        }`}
                      >
                        {desc?.title ?? item.id}
                      </p>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {item.size === 'full' ? 'Full Width' : 'Half Width'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{desc?.description ?? ''}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canManage || idx === 0}
                      aria-label={`Move ${desc?.title ?? item.id} up`}
                      onClick={() => moveWidget(idx, -1)}
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!canManage || idx === prefs.widgetOrder.length - 1}
                      aria-label={`Move ${desc?.title ?? item.id} down`}
                      onClick={() => moveWidget(idx, 1)}
                      className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!canManage}
                      aria-label={`Toggle width for ${desc?.title ?? item.id}`}
                      onClick={() => toggleWidgetSize(idx)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {item.size === 'full' ? (
                        <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{item.size === 'full' ? 'Half' : 'Full'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canManage}
                      aria-label={`${item.visible ? 'Hide' : 'Show'} ${desc?.title ?? item.id}`}
                      onClick={() => toggleWidgetVisible(idx)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {item.visible ? (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Shown
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Hidden
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Section 4: Dashboard Plugins */}
      {validSection === 'plugins' ? (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <div>
              Dashboard themes never silently install or activate plugins. Review each plugin&apos;s
              explicit permissions below before approving activation for{' '}
              <strong className="text-slate-900">{targetTheme.manifest.name}</strong>. Installed
              plugins automatically add their settings right inside this page.
            </div>
            {pendingDepsForTarget.length > 0 ? (
              <button
                type="button"
                disabled={!canManage}
                onClick={() => setApprovalModal({ theme: targetTheme, mode: 'install-only' })}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                Install Recommended ({pendingDepsForTarget.length})
              </button>
            ) : null}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Recommended for {targetTheme.manifest.name} ({compatiblePlugins.length})
            </h3>
            <div className="space-y-3">{compatiblePlugins.map(renderPluginCard)}</div>
          </div>

          {otherPlugins.length > 0 ? (
            <div className="space-y-3 pt-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Other Dashboard Plugins ({otherPlugins.length})
              </h3>
              <div className="space-y-3">{otherPlugins.map(renderPluginCard)}</div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Dedicated Settings Tab for an Installed Dashboard Plugin */}
      {activePluginTab ? (
        <DashboardThemePluginSettingsPanel
          dashboardThemeId={resolvedId}
          pluginId={activePluginTab.pluginId}
          canManage={canManage}
          onUnlinked={() => navigateSection('plugins')}
        />
      ) : null}

      {/* Section 5: Advanced & Recovery */}
      {validSection === 'advanced' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Compatibility & Responsive Contract
            </h3>
            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <dt className="text-slate-500">Theme ID</dt>
                <dd className="font-mono font-medium text-slate-900 break-all">
                  {targetTheme.manifest.id}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Version / SDK API</dt>
                <dd className="font-mono font-medium text-slate-900">
                  v{targetTheme.manifest.version} · API v{targetTheme.manifest.apiVersion}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Fluid Layout</dt>
                <dd className="font-medium text-emerald-700">
                  {targetTheme.manifest.responsive.fluidLayout ? 'Verified Fluid' : 'Fixed'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Minimum Viewport</dt>
                <dd className="font-mono font-medium text-slate-900">
                  {targetTheme.manifest.responsive.minViewportPx ?? 320}px
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Supported Viewports</dt>
                <dd className="font-mono text-slate-800 mt-0.5">
                  {targetTheme.manifest.responsive.supportedViewports.join(' · ')}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
              Rollback & Safe Mode Recovery
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              ValdevraCMS preserves your previous dashboard theme and always keeps Classic CMS available as a guaranteed Safe Mode fallback.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canManage || previousTheme?.manifest.id === activeId}
                onClick={() =>
                  void (activeProjectId
                    ? kernel.rollbackDashboardThemeInProject(activeProjectId)
                    : kernel.rollbackDashboardTheme())
                }
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
              >
                Roll back to {previousTheme?.manifest.name ?? 'Previous'}
              </button>
              <button
                type="button"
                disabled={!canManage || activeId === DEFAULT_DASHBOARD_THEME_ID}
                onClick={() =>
                  void (activeProjectId
                    ? kernel.switchDashboardThemeInProject(activeProjectId, DEFAULT_DASHBOARD_THEME_ID)
                    : kernel.switchDashboardTheme(DEFAULT_DASHBOARD_THEME_ID))
                }
                className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
              >
                Reset to Classic CMS Fallback
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/admin?safeMode=true';
                }}
                className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Boot Safe Mode
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Linked dashboard plugins active:{' '}
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {Array.from(linkedPluginIds).filter((id) => enabledPluginSet.has(id)).length}
              </span>
            </p>
          </div>
        </div>
      ) : null}

      {approvalModal ? (
        <DashboardPluginApprovalModal
          theme={approvalModal.theme}
          projectId={activeProjectId ?? undefined}
          mode={approvalModal.mode}
          onClose={() => setApprovalModal(null)}
          onCompleted={({ activatedTheme }) => {
            if (activatedTheme) {
              navigateWithValdevra(
                activeProjectId
                  ? cmsRoutes.projectDashboardTheme(activeProjectId, 'plugins')
                  : cmsRoutes.dashboardTheme('plugins')
              );
            }
          }}
        />
      ) : null}
    </div>
  );
}
