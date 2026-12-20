import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Palette,
  Plus,
  Plug,
  Power,
  Puzzle,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { ValdevraComplianceReport, ValdevraPlugin, ValdevraTheme } from '@cmsvaldevra/sdk';
import {
  getThemePresets,
  getThemeRecipe,
  resolveThemeDependencyStatus,
} from '@/src/catalog/themeRecipes';
import { checkPluginCompliance, checkThemeCompliance } from '@/src/core/compliance';
import type { CoreConflictAuditReport } from '@/src/core/coreConflictGuard';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { parseQueryString } from '@/src/core/routing';
import { useValdevraStore } from '@/src/core/store';
import { CORE_PRO_PLUGIN_ID } from '@/src/modules/core-pro';
import { CoreProView } from './CoreProView';
import { PluginSettingsStudio, ThemeSettingsStudio } from './ExtensionSettingsStudio';

type CatalogTab = 'plugins' | 'themes' | 'core';

const PAGE_SIZE = 12;

interface CatalogViewProps {
  initialTab?: CatalogTab;
}

export function CatalogView({ initialTab = 'plugins' }: CatalogViewProps) {
  const { kernel, snapshot } = useValdevraStore();
  const navSearch = useValdevraSearch();
  const [activeTab, setActiveTab] = useState<CatalogTab>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState<CatalogTab>(initialTab);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [drawerPluginId, setDrawerPluginId] = useState<string | null>(null);
  const [drawerThemeId, setDrawerThemeId] = useState<string | null>(null);
  const [drawerThemeInitialSectionId, setDrawerThemeInitialSectionId] = useState<string | undefined>(undefined);
  const [depBannerDismissedFor, setDepBannerDismissedFor] = useState<string | null>(null);
  const [depBusy, setDepBusy] = useState<string | null>(null);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [coreConflictReport, setCoreConflictReport] = useState<CoreConflictAuditReport | null>(null);
  const [checkingCoreId, setCheckingCoreId] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const rawTab = parseQueryString(navSearch).tab;
  const effectiveTab: CatalogTab =
    rawTab === 'themes' || rawTab === 'plugins' || rawTab === 'core' ? rawTab : initialTab;

  if (effectiveTab !== prevInitialTab) {
    setPrevInitialTab(effectiveTab);
    setActiveTab(effectiveTab);
    setCategoryFilter('All');
    setSearch('');
    setVisibleCount(PAGE_SIZE);
  }

  useEffect(() => {
    if (!drawerPluginId && !drawerThemeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerPluginId(null);
        setDrawerThemeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerPluginId, drawerThemeId]);

  const pluginCatalog = useMemo(() => (kernel ? kernel.getPluginCatalog() : []), [kernel]);
  const themeCatalog = useMemo(() => (kernel ? kernel.getThemeCatalog() : []), [kernel]);
  const coreCatalog = useMemo(() => (kernel ? kernel.getCorePluginCatalog() : []), [kernel]);

  const filteredPlugins = useMemo(() => {
    return pluginCatalog.filter((entry) => {
      if (entry.isCoreSdkPlugin || entry.plugin.manifest.isCoreSdkPlugin) return false;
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
  }, [pluginCatalog, categoryFilter, search]);

  const filteredThemes = useMemo(() => {
    return themeCatalog.filter((entry) => {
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
  }, [themeCatalog, categoryFilter, search]);

  const filteredCorePlugins = useMemo(() => {
    return coreCatalog.filter((entry) => {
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
  }, [coreCatalog, categoryFilter, search]);

  const totalCount =
    activeTab === 'plugins'
      ? filteredPlugins.length
      : activeTab === 'themes'
        ? filteredThemes.length
        : filteredCorePlugins.length;
  const hasMore = visibleCount < totalCount;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(totalCount, prev + PAGE_SIZE));
  }, [totalCount]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { rootMargin: '40px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore, activeTab, visibleCount]);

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

  const categories =
    activeTab === 'plugins'
      ? ['All', ...Array.from(new Set(pluginCatalog.map((c) => c.category)))]
      : activeTab === 'themes'
        ? ['All', ...Array.from(new Set(themeCatalog.map((c) => c.category)))]
        : ['All', ...Array.from(new Set(coreCatalog.map((c) => c.category)))];

  const visiblePlugins = filteredPlugins.slice(0, visibleCount);
  const visibleThemes = filteredThemes.slice(0, visibleCount);
  const visibleCorePlugins = filteredCorePlugins.slice(0, visibleCount);

  const navigateAdmin = (path: string) => {
    navigateWithValdevra(path);
  };

  const switchTab = (tab: CatalogTab) => {
    setActiveTab(tab);
    setCategoryFilter('All');
    setSearch('');
    setVisibleCount(PAGE_SIZE);
    navigateAdmin(`/admin/catalog?tab=${tab}`);
  };

  const resolvePlugin = (pluginId: string): ValdevraPlugin | undefined =>
    kernel.getPluginById(pluginId) ??
    kernel.getCatalogPluginEntry(pluginId)?.plugin ??
    kernel.getCoreCatalogEntry(pluginId)?.plugin;

  const resolveTheme = (themeId: string): ValdevraTheme | undefined =>
    kernel.getThemeById(themeId) ?? kernel.getCatalogThemeEntry(themeId)?.theme;

  const openThemeDrawer = (themeId: string, sectionId?: string) => {
    setDrawerThemeInitialSectionId(sectionId);
    setDrawerThemeId(themeId);
  };

  const closeThemeDrawer = () => {
    setDrawerThemeId(null);
    setDrawerThemeInitialSectionId(undefined);
  };

  const handleActivateTheme = async (themeId: string) => {
    await kernel.switchTheme(themeId);
    const deps = resolveThemeDependencyStatus(
      themeId,
      snapshot.enabledPlugins,
      snapshot.themeLinkedPlugins?.[themeId] ?? []
    );
    if (deps.missingRequiredIds.length > 0) {
      setDepBannerDismissedFor((prev) => (prev === themeId ? null : prev));
      const themeObj = resolveTheme(themeId);
      kernel.notify({
        title: `${themeObj?.manifest.name ?? themeId} requires ${deps.missingRequiredIds.length} plugin${deps.missingRequiredIds.length === 1 ? '' : 's'}`,
        description: 'Install and activate the dependency plugins from the banner or inside Theme Settings.',
        variant: 'default',
      });
    }
  };

  const drawerTheme = drawerThemeId ? resolveTheme(drawerThemeId) : undefined;
  const drawerPlugin = drawerPluginId ? resolvePlugin(drawerPluginId) : undefined;
  const isCoreCatalogDrawerPlugin = Boolean(
    drawerPluginId && kernel.getCoreCatalogEntry(drawerPluginId)
  );
  const drawerPluginSettingsCfg = drawerPluginId
    ? kernel.getPluginSettingsConfig(drawerPluginId)
    : undefined;
  const drawerPluginSettingsValues = drawerPluginId
    ? kernel.getPluginSettingsValues(drawerPluginId)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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
          className="inline-flex w-full sm:w-auto shrink-0 flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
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
            aria-selected={activeTab === 'themes'}
            onClick={() => switchTab('themes')}
            className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'themes'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Themes</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'core'}
            onClick={() => switchTab('core')}
            className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
      <div className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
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
              setSearch(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder={`Search ${activeTab} catalog...`}
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Tab 1: Plugin Catalog */}
      {activeTab === 'plugins' ? (
        visiblePlugins.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No plugins match your search or category filter.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visiblePlugins.map((entry) => {
              const { plugin } = entry;
              const id = entry.id;
              const inAccount = userPluginIds.includes(id);
              const isActive = enabledPluginSet.has(id);
              const isHidden = hiddenPluginIds.includes(id);
              const isLinkedToActiveTheme = activeThemeLinkedSet.has(id);

              return (
                <div
                  key={id}
                  data-catalog-item="plugin"
                  className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{plugin.manifest.name}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {entry.category} · <span className="font-mono">v{plugin.manifest.version}</span> ·{' '}
                        {entry.isCore ? (
                          'Core Module'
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
                          onClick={() => void kernel.addPluginToAccount(id)}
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
                        isLinkedToActiveTheme ? (
                          <button
                            type="button"
                            onClick={() => setDrawerThemeId(activeThemeId)}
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
                            onClick={() => void kernel.activatePluginFromTheme(activeThemeId, id)}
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
                        onClick={() => setDrawerPluginId(id)}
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
              );
            })}
          </div>
        )
      ) : null}

      {/* Tab 2: Theme Catalog */}
      {activeTab === 'themes' ? (
        <div className="space-y-4">
          {(() => {
            const recipe = getThemeRecipe(activeThemeId);
            const deps = resolveThemeDependencyStatus(
              activeThemeId,
              snapshot.enabledPlugins,
              snapshot.themeLinkedPlugins?.[activeThemeId] ?? []
            );
            if (!recipe || deps.missingRequiredIds.length === 0 || depBannerDismissedFor === activeThemeId) {
              return null;
            }
            const missingIds = deps.missingRequiredIds;
            const globalOnlySet = new Set(deps.globalOnlyRequiredIds);
            return (
              <div
                role="status"
                data-testid="catalog-theme-dependencies-prompt"
                className="rounded-lg border border-amber-200 bg-amber-50/85 p-4 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                    <Plug className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                    <span>
                      Active theme <strong>{activeThemeName}</strong> needs{' '}
                      <strong className="tabular-nums">{missingIds.length}</strong> dependency{' '}
                      {missingIds.length === 1 ? 'plugin' : 'plugins'}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!canManage || depBusy !== null}
                      onClick={async () => {
                        setDepBusy('__all__');
                        try {
                          await kernel.installRecommendedPluginsForTheme(activeThemeId, missingIds);
                        } finally {
                          setDepBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Plug className="h-3.5 w-3.5" aria-hidden="true" />
                      {depBusy === '__all__'
                        ? 'Installing...'
                        : `Install & Activate All (${missingIds.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => openThemeDrawer(activeThemeId, 'theme-plugins-hub')}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 cursor-pointer whitespace-nowrap"
                    >
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      Open Theme Plugins
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepBannerDismissedFor(activeThemeId)}
                      className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {missingIds.map((pid) => {
                    const pluginObj = resolvePlugin(pid);
                    const isGlobalOnly = globalOnlySet.has(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        disabled={!canManage || depBusy !== null}
                        onClick={async () => {
                          setDepBusy(pid);
                          try {
                            await kernel.activatePluginFromTheme(activeThemeId, pid);
                          } finally {
                            setDepBusy(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 disabled:opacity-45 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {depBusy === pid
                            ? 'Linking...'
                            : `${pluginObj?.manifest.name ?? pid}${isGlobalOnly ? ' (Link)' : ''}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

        {visibleThemes.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No themes match your search or category filter.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleThemes.map((entry) => {
              const { theme } = entry;
              const inAccount = userThemeIds.includes(entry.id);
              const isActive = snapshot.activeThemeId === entry.id;

              return (
                <div
                  key={entry.id}
                  data-catalog-item="theme"
                  className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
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
                          onClick={() => void kernel.addThemeToAccount(entry.id)}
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
                        <span className="text-xs font-semibold text-emerald-700 px-1">
                          Currently Active
                        </span>
                      )}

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
              );
            })}
          </div>
        )}
        </div>
      ) : null}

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
                onClick={() => navigateAdmin('/admin/core?section=core-catalog')}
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

          {visibleCorePlugins.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No Core SDK Pro plugins match your search or category filter.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {visibleCorePlugins.map((entry) => {
                const { plugin } = entry;
                const id = entry.id;
                const isActive = enabledCoreSet.has(id);
                const isDocked = dockedCoreSet.has(id);

                return (
                  <div
                    key={id}
                    data-catalog-item="core-plugin"
                    className={`rounded-lg border bg-white p-5 flex flex-col justify-between gap-4 ${
                      isDocked ? 'border-emerald-300' : 'border-slate-200'
                    }`}
                  >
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
                          onClick={() =>
                            void (isActive ? kernel.deactivateCorePlugin(id) : kernel.activateCorePlugin(id))
                          }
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
                            onClick={() => navigateAdmin(`/admin/core?section=${encodeURIComponent(id)}`)}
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
                            onClick={() => void kernel.activateModuleFromCorePro(id)}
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
                          onClick={() => setDrawerPluginId(id)}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Settings className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <span className="font-mono text-[10px] text-slate-400">Core SDK Pro</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Infinite Scroll Sentinel & Batch Status */}
      {totalCount > 0 ? (
        <div
          ref={sentinelRef}
          data-testid="catalog-infinite-sentinel"
          className="flex flex-col items-center justify-center gap-2 border-t border-slate-200 pt-5 pb-2 text-xs text-slate-500"
        >
          <p className="tabular-nums">
            Showing <strong className="text-slate-800">{Math.min(visibleCount, totalCount)}</strong> of{' '}
            <strong className="text-slate-800">{totalCount}</strong>{' '}
            {activeTab === 'core' ? 'core modules' : activeTab} in catalog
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

      {/* Quick Per-Plugin Settings Drawer */}
      {drawerPluginId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            drawerPluginId === CORE_PRO_PLUGIN_ID
              ? 'ValdevraCMS Core Pro configuration modal'
              : `${drawerPlugin?.manifest.name ?? 'Plugin'} settings`
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDrawerPluginId(null);
            }
          }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
        >
          {drawerPluginId === CORE_PRO_PLUGIN_ID ? (
            <div className="relative w-full max-w-4xl bg-white h-full overflow-y-auto p-5 flex flex-col gap-4 shadow-xl border-l border-slate-200">
              <button
                type="button"
                aria-label="Close plugin settings"
                onClick={() => setDrawerPluginId(null)}
                className="absolute right-4 top-4 z-10 rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="pr-10">
                <h2 className="text-base font-bold text-slate-900">
                  ValdevraCMS Core Pro Studio
                </h2>
                <p className="text-xs text-slate-500">
                  All-in-one core settings with icon-only expandable vertical menu.
                </p>
              </div>
              <div className="flex-1 min-h-0">
                <CoreProView embedded onCloseEmbedded={() => setDrawerPluginId(null)} />
              </div>
            </div>
          ) : drawerPlugin ? (
            <div className="relative w-full max-w-3xl bg-white h-full flex flex-col overflow-hidden shadow-xl border-l border-slate-200">
              <PluginSettingsStudio
                key={`${drawerPluginId}:${drawerPluginSettingsCfg?.id ?? 'none'}`}
                plugin={drawerPlugin}
                settingsSchema={drawerPluginSettingsCfg?.schema}
                settingsValues={drawerPluginSettingsValues}
                settingsDefaults={
                  drawerPluginSettingsCfg?.defaults as Record<string, unknown> | undefined
                }
                canManage={canManage}
                isActive={
                  isCoreCatalogDrawerPlugin
                    ? enabledCoreSet.has(drawerPluginId)
                    : enabledPluginSet.has(drawerPluginId)
                }
                isCore={
                  isCoreCatalogDrawerPlugin
                    ? false
                    : Boolean(
                        drawerPlugin.manifest.isCoreModule ||
                          kernel.getCatalogPluginEntry(drawerPluginId)?.isCore
                      )
                }
                isHidden={!isCoreCatalogDrawerPlugin && hiddenPluginIds.includes(drawerPluginId)}
                inAccount={isCoreCatalogDrawerPlugin ? true : userPluginIds.includes(drawerPluginId)}
                trackedDisposals={kernel.disposal.getCount(drawerPluginId)}
                onAddToAccount={
                  isCoreCatalogDrawerPlugin
                    ? undefined
                    : () => kernel.addPluginToAccount(drawerPluginId)
                }
                onToggleActive={() =>
                  isCoreCatalogDrawerPlugin
                    ? enabledCoreSet.has(drawerPluginId)
                      ? kernel.deactivateCorePlugin(drawerPluginId)
                      : kernel.activateCorePlugin(drawerPluginId)
                    : enabledPluginSet.has(drawerPluginId)
                      ? kernel.deactivatePlugin(drawerPluginId)
                      : kernel.activatePlugin(drawerPluginId)
                }
                onRunSdkCheck={() =>
                  setComplianceReport(
                    checkPluginCompliance(drawerPlugin, new Set(snapshot.registeredPluginIds))
                  )
                }
                onClose={() => setDrawerPluginId(null)}
                onSave={
                  drawerPluginSettingsCfg
                    ? async (next) => {
                        if (!canManage) return;
                        await kernel.updatePluginSettings(drawerPluginSettingsCfg.id, next);
                        kernel.notify({
                          title: 'Plugin settings saved',
                          description: `Updated configuration for ${drawerPlugin.manifest.name}.`,
                          variant: 'success',
                        });
                      }
                    : undefined
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Quick Per-Theme Settings Drawer */}
      {drawerTheme ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${drawerTheme.manifest.name} settings`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeThemeDrawer();
            }
          }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
        >
          <div className="relative w-full max-w-3xl bg-white h-full flex flex-col overflow-hidden shadow-xl border-l border-slate-200">
            <ThemeSettingsStudio
              key={`${drawerTheme.manifest.id}:${drawerThemeInitialSectionId ?? 'default'}`}
              theme={drawerTheme}
              values={snapshot.themeCustomizers[drawerTheme.manifest.id] ?? {}}
              canManage={canManage}
              isActive={snapshot.activeThemeId === drawerTheme.manifest.id}
              inAccount={userThemeIds.includes(drawerTheme.manifest.id)}
              initialSectionId={drawerThemeInitialSectionId}
              onAddToAccount={() => kernel.addThemeToAccount(drawerTheme.manifest.id)}
              onActivate={() => handleActivateTheme(drawerTheme.manifest.id)}
              onRunSdkCheck={() => setComplianceReport(checkThemeCompliance(drawerTheme))}
              onClose={closeThemeDrawer}
              onQuickApply={async (next, message) => {
                if (!canManage) return;
                await kernel.updateThemeCustomizer(drawerTheme.manifest.id, next);
                if (message) {
                  kernel.notify({
                    title: message.title,
                    description: message.description,
                    variant: 'success',
                  });
                }
              }}
              onSave={async (next) => {
                if (!canManage) return;
                await kernel.updateThemeCustomizer(drawerTheme.manifest.id, next);
                kernel.notify({
                  title: 'Theme settings saved',
                  description: `Updated configuration for ${drawerTheme.manifest.name}.`,
                  variant: 'success',
                });
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
