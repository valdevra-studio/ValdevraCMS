import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Boxes,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Layers,
  LayoutDashboard,
  Link2,
  Loader2,
  Palette,
  Plus,
  Power,
  Puzzle,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Store,
  Trash2,
  XCircle,
} from '@/src/valdevra/iconsReact';
import type {
  ValdevraComplianceReport,
  ValdevraDashboardTheme,
} from '@cmsvaldevra/sdk';
import {
  getThemePresets,
  resolveThemeDependencyStatus,
} from '@/src/catalog/themeRecipes';
import { activateThemeWithDependencies } from '@/src/core/themeActivation';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import {
  getDashboardPluginMeta,
  isDashboardPluginId,
} from '@/src/catalog/dashboardPluginsCatalog';
import type { CoreConflictAuditReport } from '@/src/core/coreConflictGuard';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { CORE_PRO_PLUGIN_ID } from '@/src/modules/core-pro';
import {
  DASHBOARD_WIDGET_CATALOG,
  WEBSITE_WIDGET_CATALOG,
} from '@/src/catalog/widgetsCatalog';
import {
  autoCaptureComponentFeaturedImage,
  buildSnapshotKey,
  extractSettingsPreviewFields,
  useComponentSnapshots,
  type ComponentSnapshotInput,
} from '@/src/core/componentSnapshots';
import { DashboardThemePreviewMini } from './DashboardThemePreviewMini';
import { DashboardPluginApprovalModal } from './DashboardPluginApprovalModal';
import { CatalogWidgetsTab } from './widgets/CatalogWidgetsTab';
import { MasterPluginsCatalogTab } from './MasterPluginsCatalogTab';
import { getMasterPluginCategories } from '@/src/catalog/masterPluginsCatalog';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { FeaturedImageBanner } from './snapshots/FeaturedImageBanner';
import { CatalogSnapshotBar } from './snapshots/CatalogSnapshotBar';

type CatalogTab =
  | 'plugins'
  | 'master-plugins'
  | 'themes'
  | 'dashboard-themes'
  | 'dashboard-plugins'
  | 'website-widgets'
  | 'dashboard-widgets'
  | 'core';

const PAGE_SIZE = 12;

interface CatalogViewProps {
  initialTab?: CatalogTab;
}

export function CatalogView({ initialTab = 'plugins' }: CatalogViewProps) {
  const { kernel, snapshot, activeProjectId, previewDashboardThemeId, setPreviewDashboardThemeId } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const query = useMemo(() => parseQueryString(navSearch), [navSearch]);
  const activeTab: CatalogTab = initialTab;
  const search = query.q ?? '';
  const categoryFilter = query.category || 'All';
  const [prevTabKey, setPrevTabKey] = useState<string>(initialTab);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [coreConflictReport, setCoreConflictReport] = useState<CoreConflictAuditReport | null>(null);
  const [checkingCoreId, setCheckingCoreId] = useState<string | null>(null);
  const [dashApprovalModal, setDashApprovalModal] = useState<{
    theme: ValdevraDashboardTheme;
    mode: 'activate' | 'install-only';
  } | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const snapshots = useComponentSnapshots();

  if (initialTab !== prevTabKey) {
    setPrevTabKey(initialTab);
    setVisibleCount(PAGE_SIZE);
  }

  const pluginCatalog = kernel ? kernel.getPluginCatalog() : [];
  const themeCatalog = kernel ? kernel.getThemeCatalog() : [];
  const dashboardThemeCatalog = kernel ? kernel.getDashboardThemeCatalog() : [];
  const coreCatalog = kernel ? kernel.getCorePluginCatalog() : [];

  const filteredPlugins = pluginCatalog.filter((entry) => {
    if (entry.isCoreSdkPlugin || entry.plugin.manifest.isCoreSdkPlugin) return false;
    if (entry.id === AI_PLATFORM_PLUGIN_ID || entry.id === SOCIAL_MASTER_PLUGIN_ID) return false;
    if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        entry.plugin.manifest.name.toLowerCase().includes(q) ||
        entry.plugin.manifest.description.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredThemes = themeCatalog.filter((entry) => {
    if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        entry.theme.manifest.name.toLowerCase().includes(q) ||
        entry.theme.manifest.description.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredDashboardThemes = dashboardThemeCatalog.filter((entry) => {
    if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        entry.theme.manifest.name.toLowerCase().includes(q) ||
        entry.theme.manifest.description.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredDashboardPlugins = pluginCatalog.filter((entry) => {
    if (!isDashboardPluginId(entry.id)) return false;
    const meta = getDashboardPluginMeta(entry.id);
    const effectiveCategory = meta?.category ?? entry.category;
    if (categoryFilter !== 'All' && effectiveCategory !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        entry.plugin.manifest.name.toLowerCase().includes(q) ||
        entry.plugin.manifest.description.toLowerCase().includes(q) ||
        effectiveCategory.toLowerCase().includes(q) ||
        (meta?.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredCorePlugins = coreCatalog.filter((entry) => {
    if (categoryFilter !== 'All' && entry.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        entry.plugin.manifest.name.toLowerCase().includes(q) ||
        entry.plugin.manifest.description.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        (entry.coreSubsystem ?? '').toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const isWidgetTab = activeTab === 'website-widgets' || activeTab === 'dashboard-widgets';
  const isMasterTab = activeTab === 'master-plugins';

  const totalCount =
    activeTab === 'plugins'
      ? filteredPlugins.length
      : activeTab === 'themes'
        ? filteredThemes.length
        : activeTab === 'dashboard-themes'
          ? filteredDashboardThemes.length
          : activeTab === 'dashboard-plugins'
            ? filteredDashboardPlugins.length
            : isWidgetTab || isMasterTab
              ? 0
              : filteredCorePlugins.length;
  const hasMore = visibleCount < totalCount;

  const updateCatalogQuery = (next: { category?: string; q?: string }) => {
    const base = activeProjectId
      ? cmsRoutes.projectCatalog(activeProjectId, activeTab)
      : cmsRoutes.catalog(activeTab);
    const sp = new URLSearchParams();
    const cat = next.category !== undefined ? next.category : categoryFilter;
    const q = (next.q !== undefined ? next.q : search).trim();
    if (cat && cat !== 'All') sp.set('category', cat);
    if (q) sp.set('q', q);
    const qs = sp.toString();
    navigateWithValdevra(qs ? `${base}?${qs}` : base, { replace: true });
  };

  const loadMore = () => {
    setVisibleCount((prev) => Math.min(totalCount, prev + PAGE_SIZE));
  };

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(totalCount, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '40px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, totalCount, activeTab, visibleCount]);

  if (!kernel || !snapshot) return null;

  const canManage = kernel.can('settings:write');
  const userPluginIds = kernel.getUserPluginIds();
  const hiddenPluginIds = kernel.getUserHiddenPluginIds();
  const userThemeIds = kernel.getUserThemeIds();
  const enabledPluginSet = new Set(snapshot.enabledPlugins);
  const enabledCoreSet = new Set(snapshot.enabledCorePlugins ?? []);
  const dockedCoreSet = new Set(
    (snapshot.coreLinkedModules ?? []).filter((pid) => enabledCoreSet.has(pid))
  );
  const activeThemeId = snapshot.activeThemeId;
  const activeThemeObj =
    kernel.getThemeById(activeThemeId) ?? kernel.getCatalogThemeEntry(activeThemeId)?.theme;
  const activeThemeName = activeThemeObj?.manifest.name ?? activeThemeId;
  const activeThemeLinkedSet = new Set(
    (snapshot.themeLinkedPlugins?.[activeThemeId] ?? []).filter((pid) => enabledPluginSet.has(pid))
  );
  const activeDashboardThemeId = snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
  const activeDashboardThemeName =
    kernel.getDashboardThemeById(activeDashboardThemeId)?.manifest.name ?? activeDashboardThemeId;
  const activeDashboardLinkedSet = new Set(
    kernel
      .getDashboardThemeLinkedPlugins(activeDashboardThemeId)
      .filter((pid) => enabledPluginSet.has(pid))
  );

  const categories =
    activeTab === 'plugins'
      ? [
          'All',
          ...Array.from(
            new Set(
              pluginCatalog
                .filter((c) => c.id !== AI_PLATFORM_PLUGIN_ID && c.id !== SOCIAL_MASTER_PLUGIN_ID)
                .map((c) => c.category)
            )
          ),
        ]
      : activeTab === 'master-plugins'
        ? Array.from(new Set([...getMasterPluginCategories(), 'AI Development', 'Social Ecosystem']))
        : activeTab === 'themes'
          ? ['All', ...Array.from(new Set(themeCatalog.map((c) => c.category)))]
          : activeTab === 'dashboard-themes'
            ? ['All', ...Array.from(new Set(dashboardThemeCatalog.map((c) => c.category)))]
            : activeTab === 'dashboard-plugins'
              ? [
                  'All',
                  ...Array.from(
                    new Set(
                      pluginCatalog
                        .filter((c) => isDashboardPluginId(c.id))
                        .map((c) => getDashboardPluginMeta(c.id)?.category ?? c.category)
                    )
                  ),
                ]
              : activeTab === 'website-widgets'
                ? ['All', ...Array.from(new Set(WEBSITE_WIDGET_CATALOG.map((w) => w.category)))]
                : activeTab === 'dashboard-widgets'
                  ? ['All', ...Array.from(new Set(DASHBOARD_WIDGET_CATALOG.map((w) => w.category)))]
                  : ['All', ...Array.from(new Set(coreCatalog.map((c) => c.category)))];

  const visiblePlugins = filteredPlugins.slice(0, visibleCount);
  const visibleThemes = filteredThemes.slice(0, visibleCount);
  const visibleDashboardThemes = filteredDashboardThemes.slice(0, visibleCount);
  const visibleDashboardPlugins = filteredDashboardPlugins.slice(0, visibleCount);
  const visibleCorePlugins = filteredCorePlugins.slice(0, visibleCount);

  const navigateAdmin = (path: string) => {
    navigateWithValdevra(path);
  };

  const switchTab = (tab: CatalogTab) => {
    setVisibleCount(PAGE_SIZE);
    navigateAdmin(activeProjectId ? cmsRoutes.projectCatalog(activeProjectId, tab) : cmsRoutes.catalog(tab));
  };

  const openThemeDrawer = (themeId: string, sectionId?: string) => {
    navigateAdmin(
      activeProjectId
        ? cmsRoutes.projectThemeSettings(activeProjectId, themeId, sectionId)
        : cmsRoutes.catalogTheme(themeId, sectionId, { from: 'catalog-themes' })
    );
  };

  const openPluginInspector = (
    pluginId: string,
    origin: 'catalog-plugins' | 'catalog-dashboard-plugins' | 'catalog-core' = 'catalog-plugins'
  ) => {
    if (pluginId === CORE_PRO_PLUGIN_ID) {
      navigateAdmin(
        activeProjectId
          ? cmsRoutes.projectCore(activeProjectId, undefined, { from: origin })
          : cmsRoutes.core(undefined, { from: origin })
      );
      return;
    }
    navigateAdmin(
      activeProjectId
        ? cmsRoutes.projectPluginSettings(activeProjectId, pluginId)
        : cmsRoutes.catalogPlugin(pluginId, undefined, { from: origin })
    );
  };

  const handleActivateTheme = async (themeId: string) => {
    await activateThemeWithDependencies(kernel, themeId);
    const themeEntry = kernel.getCatalogThemeEntry(themeId);
    if (themeEntry) {
      void autoCaptureComponentFeaturedImage(kernel, buildThemeInput(themeEntry), { quiet: true, isAutoTrigger: true });
    }
  };

  const activeDashThemePalette = (() => {
    const dt = kernel.getDashboardThemeById(activeDashboardThemeId);
    if (!dt) return undefined;
    return {
      background: dt.tokens.colors.background,
      surface: dt.tokens.colors.surface,
      surfaceMuted: dt.tokens.colors.surfaceMuted,
      text: dt.tokens.colors.text,
      textMuted: dt.tokens.colors.textMuted,
      border: dt.tokens.colors.border,
      accent: dt.tokens.colors.accent,
      accentText: dt.tokens.colors.accentText,
      cardRadius: dt.tokens.radii.card,
    };
  })();

  const buildPluginInput = (
    entry: (typeof pluginCatalog)[number],
    kind: 'plugin' | 'dashboard-plugin' = 'plugin'
  ): ComponentSnapshotInput => {
    const settingsCfg = kernel.getPluginSettingsConfig(entry.id);
    const values = snapshot.pluginSettings?.[entry.id] as Record<string, unknown> | undefined;
    return {
      kind,
      id: entry.id,
      title: entry.plugin.manifest.name,
      description: entry.plugin.manifest.description,
      version: entry.plugin.manifest.version,
      category: entry.category,
      tags: entry.tags,
      permissions: entry.plugin.manifest.permissions,
      palette: kind === 'dashboard-plugin' ? activeDashThemePalette : undefined,
      settingsFields: extractSettingsPreviewFields(settingsCfg?.schema, values),
    };
  };

  const buildThemeInput = (entry: (typeof themeCatalog)[number]): ComponentSnapshotInput => {
    const t = entry.theme;
    return {
      kind: 'website-theme',
      id: entry.id,
      title: t.manifest.name,
      description: t.manifest.description,
      version: t.manifest.version,
      category: entry.category,
      tags: entry.tags,
      palette: {
        background: t.tokens.colors.background,
        surface: t.tokens.colors.surface,
        surfaceMuted: t.tokens.colors.surfaceMuted,
        text: t.tokens.colors.text,
        textMuted: t.tokens.colors.textMuted,
        border: t.tokens.colors.border,
        accent: t.tokens.colors.accent,
        accentText: t.tokens.colors.accentText,
        cardRadius: t.tokens.radii.card,
      },
    };
  };

  const buildDashboardThemeInput = (
    entry: (typeof dashboardThemeCatalog)[number]
  ): ComponentSnapshotInput => {
    const dt = entry.theme;
    return {
      kind: 'dashboard-theme',
      id: entry.id,
      title: dt.manifest.name,
      description: dt.manifest.description,
      version: dt.manifest.version,
      category: entry.category,
      navStyle: dt.manifest.navStyle,
      appearance: dt.manifest.appearance,
      palette: {
        background: dt.tokens.colors.background,
        surface: dt.tokens.colors.surface,
        surfaceMuted: dt.tokens.colors.surfaceMuted,
        text: dt.tokens.colors.text,
        textMuted: dt.tokens.colors.textMuted,
        border: dt.tokens.colors.border,
        accent: dt.tokens.colors.accent,
        accentText: dt.tokens.colors.accentText,
        cardRadius: dt.tokens.radii.card,
      },
    };
  };

  const buildCoreInput = (entry: (typeof coreCatalog)[number]): ComponentSnapshotInput => {
    const settingsCfg = kernel.getPluginSettingsConfig(entry.id);
    const values = snapshot.pluginSettings?.[entry.id] as Record<string, unknown> | undefined;
    return {
      kind: 'core-plugin',
      id: entry.id,
      title: entry.plugin.manifest.name,
      description: entry.plugin.manifest.description,
      version: entry.plugin.manifest.version,
      category: entry.coreSubsystem ?? entry.category,
      tags: entry.tags,
      permissions: entry.plugin.manifest.permissions,
      settingsFields: extractSettingsPreviewFields(settingsCfg?.schema, values),
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Store className="h-5 w-5 text-slate-700" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Catalog</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Unified immutable database for ValdevraCMS Pro plugins, themes, and exclusive Core SDK Pro modules.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Catalog sections"
          className="valdevra-scroll-strip flex w-full sm:w-fit max-w-full overflow-x-auto flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plugins'}
            onClick={() => switchTab('plugins')}
            className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'plugins'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Puzzle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Plugins</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'master-plugins'}
            onClick={() => switchTab('master-plugins')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'master-plugins'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Boxes className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Master Plugins</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'themes'}
            onClick={() => switchTab('themes')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'themes'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Website Themes</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dashboard-themes'}
            onClick={() => switchTab('dashboard-themes')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'dashboard-themes'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dashboard Themes</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dashboard-plugins'}
            onClick={() => switchTab('dashboard-plugins')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'dashboard-plugins'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dashboard Plugins</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'website-widgets'}
            onClick={() => switchTab('website-widgets')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'website-widgets'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Website Widgets</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dashboard-widgets'}
            onClick={() => switchTab('dashboard-widgets')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'dashboard-widgets'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Box className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Dashboard Widgets</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'core'}
            onClick={() => switchTab('core')}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'core'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Core Module</span>
          </button>
        </div>
      </div>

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

      {/* Filter & Search Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 sm:p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between min-w-0">
        <div className="valdevra-scroll-strip flex min-w-0 flex-1 flex-nowrap sm:flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                updateCatalogQuery({ category: cat });
                setVisibleCount(PAGE_SIZE);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full shrink-0 lg:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label={`Search ${activeTab} catalog`}
            value={search}
            onChange={(e) => {
              updateCatalogQuery({ q: e.target.value });
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder={`Search ${activeTab} catalog...`}
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Tab 1: Plugin Catalog */}
      {activeTab === 'plugins' ? (
        <div className="space-y-4">
          <CatalogSnapshotBar
            kernel={kernel}
            kind="plugin"
            label="Plugins"
            items={filteredPlugins.map((e) => buildPluginInput(e, 'plugin'))}
            snapshots={snapshots}
          />
          {categoryFilter === 'All' ? (
            <MasterPluginsCatalogTab
              search={search}
              categoryFilter="All"
              kernel={kernel}
              snapshot={snapshot}
              canManage={canManage}
              embedded
            />
          ) : null}
          {visiblePlugins.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No plugins match your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visiblePlugins.map((entry) => {
              const { plugin } = entry;
              const id = entry.id;
              const inAccount = userPluginIds.includes(id);
              const isActive = enabledPluginSet.has(id);
              const isHidden = hiddenPluginIds.includes(id);
              const isLinkedToActiveTheme = activeThemeLinkedSet.has(id);
              const snapshotInput = buildPluginInput(entry, 'plugin');

              return (
                <div
                  key={id}
                  data-catalog-item="plugin"
                  className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={snapshotInput}
                      snapshotRecord={snapshots[buildSnapshotKey('plugin', id)]}
                      compact
                    />
                    <div className="space-y-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900">{plugin.manifest.name}</h2>
                        {isDashboardPluginId(id) ? (
                          <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                            Dashboard Plugin
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {entry.category} · <span className="font-mono">v{plugin.manifest.version}</span> ·{' '}
                        {entry.isCore ? (
                          'Core Module'
                        ) : isDashboardPluginId(id) && activeDashboardLinkedSet.has(id) ? (
                          <span className="font-semibold text-emerald-700">
                            Active · Linked in {activeDashboardThemeName}
                          </span>
                        ) : isLinkedToActiveTheme ? (
                          <span className="font-semibold text-emerald-700">
                            Active · Linked in {activeThemeName}
                          </span>
                        ) : inAccount ? (
                          <span className={isActive ? 'font-semibold text-emerald-700' : 'font-medium text-amber-700'}>
                            In Account ({isActive ? 'Active globally' : 'Inactive'}
                            {isHidden ? ', Hidden' : ''})
                          </span>
                        ) : (
                          'Catalog'
                        )}
                      </p>
                    </div>
                    <p className="text-sm text-slate-600">{plugin.manifest.description}</p>
                    <p className="font-mono text-[11px] text-slate-400">{entry.tags.join(' · ')}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {!inAccount ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Add ${plugin.manifest.name} to My Account`}
                          onClick={async () => {
                            await kernel.addPluginToAccount(id);
                            void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to My Account
                        </button>
                      ) : !entry.isCore ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${plugin.manifest.name}`}
                          onClick={() =>
                            void (isActive ? kernel.deactivatePlugin(id) : kernel.activatePlugin(id))
                          }
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 ${
                            isActive
                              ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          {isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">Required Core</span>
                      )}

                      {!entry.isCore ? (
                        isDashboardPluginId(id) ? (
                          activeDashboardLinkedSet.has(id) ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateAdmin(
                                  activeProjectId
                                    ? cmsRoutes.projectDashboardTheme(activeProjectId, `plugin:${id}`)
                                    : cmsRoutes.dashboardTheme(`plugin:${id}`)
                                )
                              }
                              title={`Open ${plugin.manifest.name} settings inside ${activeDashboardThemeName}`}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              In Active Dashboard
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canManage}
                              title={`Install, activate, and show settings inside ${activeDashboardThemeName}`}
                              onClick={async () => {
                                await kernel.activatePluginFromDashboardTheme(
                                  activeDashboardThemeId,
                                  id
                                );
                                void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-40 whitespace-nowrap"
                            >
                              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                              {isActive ? 'Link in Dashboard' : 'Install in Dashboard'}
                            </button>
                          )
                        ) : isLinkedToActiveTheme ? (
                          <button
                            type="button"
                            onClick={() => openThemeDrawer(activeThemeId)}
                            title={`Open ${activeThemeName} settings to manage this linked plugin`}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            In Active Theme
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canManage}
                            aria-label={`Install ${plugin.manifest.name} in ${activeThemeName}`}
                            title={`Install, activate, and show settings inside ${activeThemeName}`}
                            onClick={async () => {
                              await kernel.activatePluginFromTheme(activeThemeId, id);
                              void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap"
                          >
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {isActive ? 'Link in Theme' : 'Install in Theme'}
                          </button>
                        )
                      ) : null}

                      <button
                        type="button"
                        aria-label={`Settings for ${plugin.manifest.name}`}
                        title={`Configure ${plugin.manifest.name} settings`}
                        onClick={() => openPluginInspector(id, 'catalog-plugins')}
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Settings className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {inAccount && !entry.isCore ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`${isHidden ? 'Show' : 'Hide'} ${plugin.manifest.name}`}
                          onClick={() =>
                            void (isHidden
                              ? kernel.unhidePluginForUser(id)
                              : kernel.hidePluginForUser(id))
                          }
                          className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          title={isHidden ? 'Show in My Plugins' : 'Hide from My Plugins'}
                        >
                          {isHidden ? (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Remove ${plugin.manifest.name} from account`}
                          onClick={() => void kernel.removePluginFromAccount(id)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                    ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      ) : null}

      {/* Tab 2: Theme Catalog */}
      {activeTab === 'themes' ? (
        <div className="space-y-4">
          <CatalogSnapshotBar
            kernel={kernel}
            kind="website-theme"
            label="Website Themes"
            items={filteredThemes.map((e) => buildThemeInput(e))}
            snapshots={snapshots}
          />

        {visibleThemes.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No themes match your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visibleThemes.map((entry) => {
              const { theme } = entry;
              const inAccount = userThemeIds.includes(entry.id);
              const isActive = snapshot.activeThemeId === entry.id;
              const themeSnapInput = buildThemeInput(entry);

              return (
                <div
                  key={entry.id}
                  data-catalog-item="theme"
                  className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={themeSnapInput}
                      snapshotRecord={snapshots[buildSnapshotKey('website-theme', entry.id)]}
                    />
                    <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">{theme.manifest.name}</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {entry.category} · <span className="font-mono">v{theme.manifest.version}</span> ·{' '}
                          {isActive ? (
                            <span className="font-semibold text-emerald-700">Active Theme</span>
                          ) : inAccount ? (
                            <span className="font-medium text-slate-800">In My Account</span>
                          ) : (
                            'Catalog'
                          )}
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
                    <p className="text-[11px] text-slate-500">
                      {(() => {
                        const presets = getThemePresets(entry.id);
                        const deps = resolveThemeDependencyStatus(
                          entry.id,
                          snapshot.enabledPlugins,
                          snapshot.themeLinkedPlugins?.[entry.id] ?? []
                        );
                        const parts: string[] = [];
                        if (presets.length > 0) {
                          parts.push(`${presets.length} preset${presets.length === 1 ? '' : 's'}`);
                        }
                        if (deps.requiredMasterIds.length > 0) {
                          parts.push(
                            `${deps.requiredMasterIds.length} master${deps.requiredMasterIds.length === 1 ? '' : 's'}`
                          );
                        }
                        if (deps.requiredIds.length > 0) {
                          parts.push(
                            `${deps.activeLinkedIds.length}/${deps.requiredIds.length} required plugins`
                          );
                        }
                        return parts.length > 0 ? parts.join(' · ') : entry.tags.join(' · ');
                      })()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {!inAccount ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Add ${theme.manifest.name} to My Account`}
                          onClick={async () => {
                            await kernel.addThemeToAccount(entry.id);
                            void autoCaptureComponentFeaturedImage(kernel, themeSnapInput, { quiet: true, isAutoTrigger: true });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to My Account
                        </button>
                      ) : !isActive ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Activate ${theme.manifest.name}`}
                          onClick={() => void handleActivateTheme(entry.id)}
                          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                        >
                          Activate Theme
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Preview ${theme.manifest.name} live`}
                          onClick={() => {
                            const proj = activeProjectId
                              ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
                              : undefined;
                            navigateAdmin(
                              activeProjectId
                                ? resolveProjectPreviewHref(proj, {
                                    previewTheme: entry.id,
                                    from: 'catalog-themes',
                                    fromProjectId: activeProjectId,
                                  })
                                : cmsRoutes.previewTheme(entry.id, { from: 'catalog-themes' })
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Preview Live
                        </button>
                      )}

                      {!isActive ? (
                        <button
                          type="button"
                          aria-label={`Preview ${theme.manifest.name}`}
                          title={`Preview ${theme.manifest.name} live`}
                          onClick={() => {
                            const proj = activeProjectId
                              ? (snapshot.projects ?? []).find((p) => p.id === activeProjectId)
                              : undefined;
                            navigateAdmin(
                              activeProjectId
                                ? resolveProjectPreviewHref(proj, {
                                    previewTheme: entry.id,
                                    from: 'catalog-themes',
                                    fromProjectId: activeProjectId,
                                  })
                                : cmsRoutes.previewTheme(entry.id, { from: 'catalog-themes' })
                            );
                          }}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}

                      <button
                        type="button"
                        aria-label={`Settings for ${theme.manifest.name}`}
                        title={`Configure ${theme.manifest.name} settings`}
                        onClick={() => openThemeDrawer(entry.id)}
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Settings className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {inAccount && !entry.isCore && !isActive ? (
                      <button
                        type="button"
                        disabled={!canManage}
                        aria-label={`Remove ${theme.manifest.name} from account`}
                        onClick={() => void kernel.removeThemeFromAccount(entry.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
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
      ) : null}

      {/* Tab 2b: Dashboard Themes Catalog */}
      {activeTab === 'dashboard-themes' ? (() => {
        const installedDashIds = kernel.getUserDashboardThemeIds();
        const activeDashId = snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
        return (
          <div className="space-y-4">
            <CatalogSnapshotBar
              kernel={kernel}
              kind="dashboard-theme"
              label="Dashboard Themes"
              items={filteredDashboardThemes.map((e) => buildDashboardThemeInput(e))}
              snapshots={snapshots}
            />
            {visibleDashboardThemes.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No dashboard themes match your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visibleDashboardThemes.map((entry) => {
              const dt = entry.theme;
              const isInstalled = installedDashIds.includes(entry.id);
              const isDashActive = activeDashId === entry.id;
              const isPreviewing = previewDashboardThemeId === entry.id;
              const dashSnapInput = buildDashboardThemeInput(entry);

              return (
                <div
                  key={entry.id}
                  data-catalog-item="dashboard-theme"
                  className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={dashSnapInput}
                      snapshotRecord={snapshots[buildSnapshotKey('dashboard-theme', entry.id)]}
                      fallback={<DashboardThemePreviewMini theme={dt} active={isDashActive} fillContainer />}
                    />
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-semibold text-slate-900">
                          {dt.manifest.name}
                        </h2>
                        <span className="font-mono text-[10px] text-slate-500">
                          v{dt.manifest.version}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {entry.category} ·{' '}
                        {isDashActive ? (
                          <span className="font-semibold text-emerald-700">Active Dashboard</span>
                        ) : isInstalled ? (
                          <span className="font-medium text-slate-800">Installed</span>
                        ) : (
                          'Available'
                        )}
                      </p>
                      <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                        {dt.manifest.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-500">
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                          {dt.manifest.navStyle}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                          {dt.manifest.density}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                          {dt.manifest.appearance}
                        </span>
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                          {dt.manifest.responsive.minViewportPx ?? 320}px+ fluid
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {!isInstalled ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={async () => {
                            await kernel.addDashboardThemeToAccount(entry.id);
                            void autoCaptureComponentFeaturedImage(kernel, dashSnapInput, { quiet: true, isAutoTrigger: true });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Install Theme
                        </button>
                      ) : !isDashActive ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={async () => {
                            const hasPending = dt.manifest.dependencies.some((dep) => {
                              const exists = Boolean(
                                kernel.getPluginById(dep.pluginId) ??
                                  kernel.getCatalogPluginEntry(dep.pluginId)?.plugin
                              );
                              if (!exists) return false;
                              const tLinked = kernel.getDashboardThemeLinkedPlugins(entry.id);
                              return !(tLinked.includes(dep.pluginId) && enabledPluginSet.has(dep.pluginId));
                            });
                            if (hasPending) {
                              setDashApprovalModal({ theme: dt, mode: 'activate' });
                              return;
                            }
                            setPreviewDashboardThemeId(null);
                            await kernel.switchDashboardTheme(entry.id);
                          }}
                          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                        >
                          Activate
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-700 px-1">Active</span>
                      )}

                      <button
                        type="button"
                        onClick={() => setPreviewDashboardThemeId(isPreviewing ? null : entry.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                          isPreviewing
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        {isPreviewing ? 'Exit' : 'Preview'}
                      </button>

                      <button
                        type="button"
                        aria-label={`Configure ${dt.manifest.name}`}
                        onClick={() =>
                          navigateAdmin(
                            activeProjectId
                              ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, entry.id)
                              : cmsRoutes.catalogDashboardTheme(entry.id, undefined, {
                                  from: 'catalog-dashboard-themes',
                                })
                          )
                        }
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                      >
                        <Settings className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {isInstalled && !isDashActive && !dt.manifest.isCoreFallback && entry.id !== DEFAULT_DASHBOARD_THEME_ID ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Remove ${dt.manifest.name} from account`}
                          onClick={() => void kernel.removeDashboardThemeFromAccount(entry.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {dt.manifest.dependencies.length} optional plugin
                      {dt.manifest.dependencies.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
            )}
          </div>
        );
      })() : null}

      {/* Tab 2c: Dashboard Plugins Catalog */}
      {activeTab === 'dashboard-plugins' ? (() => {
        const activeDashId = snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID;
        const activeDashTheme = kernel.getDashboardThemeById(activeDashId);
        const linkedDashSet = new Set(
          kernel.getDashboardThemeLinkedPlugins(activeDashId).filter((pid) => enabledPluginSet.has(pid))
        );
        return visibleDashboardPlugins.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No dashboard plugins match your search or category filter.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-600">
              Dashboard plugins extend the active administration workspace (
              <strong className="text-slate-900">{activeDashTheme?.manifest.name ?? activeDashId}</strong>
              ) using real repository and runtime data. Permissions are always reviewed explicitly before activation.
            </div>
            <CatalogSnapshotBar
              kernel={kernel}
              kind="dashboard-plugin"
              label="Dashboard Plugins"
              items={filteredDashboardPlugins.map((e) => buildPluginInput(e, 'dashboard-plugin'))}
              snapshots={snapshots}
            />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {visibleDashboardPlugins.map((entry) => {
                const { plugin, id } = entry;
                const meta = getDashboardPluginMeta(id);
                const inAccount = userPluginIds.includes(id);
                const isActive = enabledPluginSet.has(id);
                const isLinked = linkedDashSet.has(id);
                const matchesCurrentDash = activeDashTheme
                  ? (meta?.compatibleDashboardTypes.includes(activeDashTheme.manifest.homePreset) ?? false)
                  : false;
                const dashPluginSnapInput = buildPluginInput(entry, 'dashboard-plugin');

                return (
                  <div
                    key={id}
                    data-catalog-item="dashboard-plugin"
                    className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                      isLinked ? 'border-emerald-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-3">
                      <FeaturedImageBanner
                        kernel={kernel}
                        input={dashPluginSnapInput}
                        snapshotRecord={snapshots[buildSnapshotKey('dashboard-plugin', id)]}
                        compact
                      />
                      <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-base font-semibold text-slate-900">
                            {plugin.manifest.name}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {meta?.category ?? entry.category} ·{' '}
                            <span className="font-mono">v{plugin.manifest.version}</span>
                            {matchesCurrentDash ? (
                              <span className="font-semibold text-emerald-700"> · Best fit</span>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {meta?.summary ?? plugin.manifest.description}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {plugin.manifest.permissions.slice(0, 4).map((perm) => (
                          <span
                            key={perm}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                      {meta ? (
                        <p className="font-mono text-[10px] text-slate-400">
                          types: {meta.compatibleDashboardTypes.join(' · ')}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        {isLinked ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                navigateAdmin(
                                  activeProjectId
                                    ? cmsRoutes.projectDashboardTheme(activeProjectId, `plugin:${id}`)
                                    : cmsRoutes.dashboardTheme(`plugin:${id}`)
                                )
                              }
                              className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              Theme Settings
                            </button>
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() =>
                                void kernel.unlinkPluginFromDashboardTheme(activeDashId, id, {
                                  deactivate: true,
                                })
                              }
                              className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
                            >
                              Deactivate
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={async () => {
                              await kernel.activatePluginFromDashboardTheme(activeDashId, id);
                              void autoCaptureComponentFeaturedImage(kernel, dashPluginSnapInput, { quiet: true, isAutoTrigger: true });
                            }}
                            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                          >
                            {isActive ? 'Link to Dashboard' : inAccount ? 'Activate & Link' : 'Install & Link'}
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Settings for ${plugin.manifest.name}`}
                          onClick={() => openPluginInspector(id, 'catalog-dashboard-plugins')}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                        >
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {inAccount && !isLinked && !isActive && !entry.isCore ? (
                          <button
                            type="button"
                            disabled={!canManage}
                            aria-label={`Remove ${plugin.manifest.name} from account`}
                            onClick={() => void kernel.removePluginFromAccount(id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Remove
                          </button>
                        ) : null}
                      </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })() : null}

      {/* Tab 3: Core Catalog (Core SDK Pro Only) */}
      {activeTab === 'core' ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
                Core SDK Pro Exclusive Modules · {enabledCoreSet.size} / {coreCatalog.length} Extending Core Pro
              </p>
              <p className="text-xs text-slate-600">
                Core Modules extend ValdevraCMS Core Pro exclusively and never install into user plugins or themes. Dock any module inside Core Pro for unified settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCoreConflictReport(kernel.verifyCoreStackConflicts())}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Verify Core Conflicts</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateAdmin(
                    activeProjectId
                      ? cmsRoutes.projectCore(activeProjectId, 'core-catalog', { from: 'catalog-core' })
                      : cmsRoutes.core('core-catalog', { from: 'catalog-core' })
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <span>Open Core Pro Catalog</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {coreConflictReport ? (
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  {coreConflictReport.valid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-semibold text-slate-900">
                    Core Conflict Check: {coreConflictReport.valid ? 'Conflict-Free' : 'Conflicts Detected'} ·{' '}
                    {coreConflictReport.activeCoreModuleCount} Active
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCoreConflictReport(null)}
                  className="text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <p className="px-4 py-2.5 text-slate-600">{coreConflictReport.summary}</p>
              {coreConflictReport.blockingConflicts.length > 0 ||
              coreConflictReport.warnings.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {[...coreConflictReport.blockingConflicts, ...coreConflictReport.warnings].map(
                    (c) => (
                      <div key={c.id} className="px-4 py-2 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{c.title}</span>
                          <span
                            className={`font-mono text-[10px] uppercase font-semibold ${
                              c.severity === 'block' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {c.scope} · {c.severity}
                          </span>
                        </div>
                        <p className="text-slate-600">{c.reason}</p>
                        <p className="text-[11px] text-slate-500">Fix: {c.recommendation}</p>
                      </div>
                    )
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          <CatalogSnapshotBar
            kernel={kernel}
            kind="core-plugin"
            label="Core Modules"
            items={filteredCorePlugins.map((e) => buildCoreInput(e))}
            snapshots={snapshots}
          />

          {visibleCorePlugins.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No Core SDK Pro plugins match your search or category filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {visibleCorePlugins.map((entry) => {
                const { plugin } = entry;
                const id = entry.id;
                const isActive = enabledCoreSet.has(id);
                const isDocked = dockedCoreSet.has(id);
                const coreSnapInput = buildCoreInput(entry);

                return (
                  <div
                    key={id}
                    data-catalog-item="core-plugin"
                    className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                      isDocked ? 'border-emerald-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-3">
                      <FeaturedImageBanner
                        kernel={kernel}
                        input={coreSnapInput}
                        snapshotRecord={snapshots[buildSnapshotKey('core-plugin', id)]}
                        compact
                      />
                      <div className="space-y-2">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">{plugin.manifest.name}</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {entry.coreSubsystem ?? entry.category} ·{' '}
                          <span className="font-mono">v{plugin.manifest.version}</span> ·{' '}
                          {isDocked ? (
                            <span className="font-semibold text-emerald-700">
                              Active · Docked in Core Pro
                            </span>
                          ) : isActive ? (
                            <span className="font-medium text-amber-700">
                              Active globally (Not docked in Core Pro)
                            </span>
                          ) : (
                            'Core Catalog'
                          )}
                        </p>
                      </div>
                      <p className="text-sm text-slate-600">{plugin.manifest.description}</p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {plugin.manifest.exclusiveDomain
                          ? `domain:${plugin.manifest.exclusiveDomain} · `
                          : ''}
                        {plugin.manifest.conflicts && Object.keys(plugin.manifest.conflicts).length > 0
                          ? `conflicts:${Object.keys(plugin.manifest.conflicts).join(',')} · `
                          : ''}
                        {entry.tags.join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${plugin.manifest.name} in Core SDK`}
                          onClick={async () => {
                            if (isActive) {
                              await kernel.deactivateCorePlugin(id);
                            } else {
                              await kernel.activateCorePlugin(id);
                              void autoCaptureComponentFeaturedImage(kernel, coreSnapInput, { quiet: true, isAutoTrigger: true });
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                            isActive
                              ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          {isActive ? 'Deactivate from Core' : 'Activate in Core SDK'}
                        </button>

                        {isDocked ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigateAdmin(
                                activeProjectId
                                  ? cmsRoutes.projectCore(activeProjectId, id, { from: 'catalog-core' })
                                  : cmsRoutes.core(id, { from: 'catalog-core' })
                              )
                            }
                            title="Open this docked module inside ValdevraCMS Core Pro"
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>In Core Pro</span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canManage}
                            aria-label={`${isActive ? 'Link' : 'Install'} ${plugin.manifest.name} in Core Pro`}
                            title="Install, activate, and dock settings inside ValdevraCMS Core Pro"
                            onClick={async () => {
                              await kernel.activateModuleFromCorePro(id);
                              void autoCaptureComponentFeaturedImage(kernel, coreSnapInput, { quiet: true, isAutoTrigger: true });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                          >
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isActive ? 'Link in Core Pro' : 'Install in Core Pro'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={checkingCoreId === id}
                          aria-label={`Check Core conflicts for ${plugin.manifest.name}`}
                          title="Run dry-run Core SDK Pro & module conflict check"
                          onClick={() => {
                            setCheckingCoreId(id);
                            void kernel
                              .previewCoreModuleActivation(id, { linkToCorePro: false })
                              .finally(() => setCheckingCoreId(null));
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{checkingCoreId === id ? 'Checking...' : 'Check'}</span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Settings for ${plugin.manifest.name}`}
                          title={`Configure ${plugin.manifest.name} settings`}
                          onClick={() => openPluginInspector(id, 'catalog-core')}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <span className="font-mono text-[10px] text-slate-400">Core SDK Pro</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Tab: Master Plugins */}
      {activeTab === 'master-plugins' ? (
        <MasterPluginsCatalogTab
          search={search}
          categoryFilter={categoryFilter}
          kernel={kernel}
          snapshot={snapshot}
          canManage={canManage}
        />
      ) : null}

      {/* Tabs: Website & Dashboard Widgets */}
      {activeTab === 'website-widgets' || activeTab === 'dashboard-widgets' ? (
        <CatalogWidgetsTab
          surface={activeTab === 'website-widgets' ? 'website' : 'dashboard'}
          search={search}
          categoryFilter={categoryFilter}
          kernel={kernel}
          snapshot={snapshot}
          canManage={canManage}
        />
      ) : null}

      {/* Infinite Scroll Sentinel & Batch Status */}
      {!isWidgetTab && !isMasterTab && totalCount > 0 ? (
        <div
          ref={sentinelRef}
          data-testid="catalog-infinite-sentinel"
          className="flex flex-col items-center justify-center gap-2 border-t border-slate-200 pt-5 pb-2 text-xs text-slate-500"
        >
          <p className="tabular-nums">
            Showing <strong className="text-slate-800">{Math.min(visibleCount, totalCount)}</strong> of{' '}
            <strong className="text-slate-800">{totalCount}</strong>{' '}
            {activeTab === 'core'
              ? 'core modules'
              : activeTab === 'dashboard-themes'
                ? 'dashboard themes'
                : activeTab === 'dashboard-plugins'
                  ? 'dashboard plugins'
                  : activeTab}{' '}
            in catalog
          </p>
          {hasMore ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={loadMore}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Load more ({totalCount - visibleCount} remaining)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(totalCount)}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Show All ({totalCount})
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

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
