import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Layers,
  LayoutDashboard,
  Link2,
  Loader2,
  Package,
  Palette,
  Plus,
  Power,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Tag,
  Trash2,
  X,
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
import {
  activateDashboardThemeWithDependencies,
  activateThemeWithDependencies,
  resolveDashboardThemeDependencies,
} from '@/src/core/themeActivation';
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
import { FrameworkPackagesCatalogTab } from './FrameworkPackagesCatalogTab';
import { FRAMEWORK_PACKAGES_CATALOG } from '@/src/catalog/frameworkPackagesCatalog';
import {
  getMasterPluginCategories,
  MASTER_PLUGIN_CATALOG,
} from '@/src/catalog/masterPluginsCatalog';
import {
  getCatalogThemeSurface,
  getCatalogThemeSurfaceLabel,
  isValidAllFilter,
  isValidPluginSurface,
  isValidThemeSurface,
  isValidWidgetSurface,
  resolveCatalogPrimarySection,
  type CatalogAllFilter,
  type CatalogPluginSurface,
  type CatalogThemeSurface,
  type CatalogWidgetSurface,
} from '@/src/catalog/catalogTaxonomy';
import {
  buildCatalogItemKey,
  collectTagCounts,
  isValidCatalogSortMode,
  isValidCatalogStatusFilter,
  itemMatchesTag,
  moveCatalogItem,
  reorderCatalogItemsByDrop,
  resetAllCatalogOrganization,
  resetCatalogItemOverride,
  resolveItemCategory,
  resolveItemPinned,
  resolveItemTags,
  resolveThemeSurfaceWithOverride,
  saveCatalogOrganizationState,
  sortCatalogItemsByMode,
  updateCatalogItemOverride,
  useCatalogOrganization,
  type CatalogItemDescriptor,
  type CatalogSortMode,
  type CatalogStatusFilter,
} from '@/src/catalog/catalogOrganization';
import { CatalogTagChips } from './CatalogTagChips';
import { CatalogArrangeControls } from './CatalogArrangeControls';
import {
  CatalogItemOrganizerModal,
  type CatalogOrganizerTarget,
} from './CatalogItemOrganizerModal';
import { CatalogTaxonomyManagerModal } from './CatalogTaxonomyManagerModal';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { FeaturedImageBanner } from './snapshots/FeaturedImageBanner';
import { CatalogSnapshotBar } from './snapshots/CatalogSnapshotBar';

type CatalogTab =
  | 'all'
  | 'plugins'
  | 'master-plugins'
  | 'framework-packages'
  | 'themes'
  | 'dashboard-themes'
  | 'dashboard-plugins'
  | 'widgets'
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
  const activeTag = query.tag ?? '';
  const sortMode: CatalogSortMode = isValidCatalogSortMode(query.sort) ? query.sort : 'manual';
  const statusFilter: CatalogStatusFilter = isValidCatalogStatusFilter(query.status)
    ? query.status
    : 'all';
  const [prevTabKey, setPrevTabKey] = useState<string>(initialTab);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [complianceReport, setComplianceReport] = useState<ValdevraComplianceReport | null>(null);
  const [coreConflictReport, setCoreConflictReport] = useState<CoreConflictAuditReport | null>(null);
  const [checkingCoreId, setCheckingCoreId] = useState<string | null>(null);
  const [arrangeMode, setArrangeMode] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [taxonomyModalOpen, setTaxonomyModalOpen] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [organizerTarget, setOrganizerTarget] = useState<CatalogOrganizerTarget | null>(null);
  const [dashApprovalModal, setDashApprovalModal] = useState<{
    theme: ValdevraDashboardTheme;
    mode: 'activate' | 'install-only';
  } | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const snapshots = useComponentSnapshots();
  const orgState = useCatalogOrganization();

  if (initialTab !== prevTabKey) {
    setPrevTabKey(initialTab);
    setVisibleCount(PAGE_SIZE);
  }

  const pluginCatalog = kernel ? kernel.getPluginCatalog() : [];
  const themeCatalog = kernel ? kernel.getThemeCatalog() : [];
  const dashboardThemeCatalog = kernel ? kernel.getDashboardThemeCatalog() : [];
  const coreCatalog = kernel ? kernel.getCorePluginCatalog() : [];

  const resolvedRoute = resolveCatalogPrimarySection(activeTab);
  const primarySection = resolvedRoute.section;
  const catalogTabListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = catalogTabListRef.current;
    if (!container) return;
    const centerActiveTab = () => {
      const activeTab = container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
      if (!activeTab || container.scrollWidth <= container.clientWidth) return;
      const containerRect = container.getBoundingClientRect();
      const tabRect = activeTab.getBoundingClientRect();
      const delta = tabRect.left - containerRect.left - container.clientWidth / 2 + tabRect.width / 2;
      container.scrollLeft = Math.max(0, container.scrollLeft + delta);
    };
    const rafId = window.requestAnimationFrame(centerActiveTab);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(centerActiveTab) : null;
    ro?.observe(container);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [primarySection]);
  const rawSurface = query.surface;
  const themeSurface: CatalogThemeSurface = isValidThemeSurface(rawSurface)
    ? rawSurface
    : resolvedRoute.defaultThemeSurface;
  const pluginSurface: CatalogPluginSurface = isValidPluginSurface(rawSurface)
    ? rawSurface
    : resolvedRoute.defaultPluginSurface;
  const widgetSurface: CatalogWidgetSurface = isValidWidgetSurface(rawSurface)
    ? rawSurface
    : resolvedRoute.defaultWidgetSurface;
  const allFilter: CatalogAllFilter = isValidAllFilter(rawSurface) ? rawSurface : 'all';

  const matchesSearch = (parts: Array<string | undefined | readonly string[]>) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return parts.some((part) => {
      if (!part) return false;
      if (typeof part === 'string') return part.toLowerCase().includes(q);
      return part.some((item) => item.toLowerCase().includes(q));
    });
  };

  const allStandardPlugins = pluginCatalog.filter((entry) => {
    if (entry.isCoreSdkPlugin || entry.plugin.manifest.isCoreSdkPlugin) return false;
    if (entry.id === AI_PLATFORM_PLUGIN_ID || entry.id === SOCIAL_MASTER_PLUGIN_ID) return false;
    return true;
  });
  const siteAppPluginPool = allStandardPlugins.filter((entry) => !isDashboardPluginId(entry.id));
  const dashboardPluginPool = pluginCatalog.filter((entry) => isDashboardPluginId(entry.id));

  const safeProjectBucket = activeProjectId ? snapshot?.projectData?.[activeProjectId] : undefined;
  const safeEnabledPluginSet = new Set(
    safeProjectBucket ? safeProjectBucket.enabledPlugins : (snapshot?.enabledPlugins ?? [])
  );
  const safeEnabledCoreSet = new Set(snapshot?.enabledCorePlugins ?? []);
  const safeActiveThemeId = activeProjectId
    ? (safeProjectBucket?.activeThemeId ?? '')
    : (snapshot?.activeThemeId ?? '');
  const safeActiveDashThemeId = activeProjectId
    ? (safeProjectBucket?.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID)
    : (snapshot?.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID);
  const safeDashWidgetMap = new Map(
    (kernel && snapshot
      ? kernel.getDashboardPreferences(safeActiveDashThemeId).widgetOrder
      : []
    ).map((w) => [w.id, Boolean(w.visible)])
  );

  const matchesStatus = (isActive: boolean, isPinned: boolean) => {
    if (statusFilter === 'active') return isActive;
    if (statusFilter === 'inactive') return !isActive;
    if (statusFilter === 'pinned') return isPinned;
    return true;
  };

  const filteredPlugins = sortCatalogItemsByMode(
    allStandardPlugins.filter((entry) => {
      if (primarySection === 'plugins' && pluginSurface === 'site-app' && isDashboardPluginId(entry.id)) {
        return false;
      }
      if (primarySection === 'plugins' && pluginSurface === 'dashboard') {
        return false;
      }
      const effCat = resolveItemCategory(orgState, 'plugin', entry.id, entry.category);
      const effTags = resolveItemTags(orgState, 'plugin', entry.id, entry.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'plugin', entry.id);
      if (!matchesStatus(safeEnabledPluginSet.has(entry.id), isPinned)) return false;
      return matchesSearch([
        entry.plugin.manifest.name,
        entry.plugin.manifest.description,
        effCat,
        effTags,
      ]);
    }),
    (entry) => buildCatalogItemKey('plugin', entry.id),
    (entry) => entry.plugin.manifest.name,
    (entry) => safeEnabledPluginSet.has(entry.id),
    orgState,
    sortMode
  );

  const getEffectiveFrontendThemeSurface = (entry: (typeof themeCatalog)[number]) =>
    resolveThemeSurfaceWithOverride(orgState, 'theme', entry.id, getCatalogThemeSurface(entry));
  const getEffectiveDashboardThemeSurface = (entry: (typeof dashboardThemeCatalog)[number]) =>
    resolveThemeSurfaceWithOverride(orgState, 'dashboard-theme', entry.id, 'dashboard');

  const websiteThemePoolCount =
    themeCatalog.filter((e) => getEffectiveFrontendThemeSurface(e) === 'website').length +
    dashboardThemeCatalog.filter((e) => getEffectiveDashboardThemeSurface(e) === 'website').length;
  const appThemePoolCount =
    themeCatalog.filter((e) => getEffectiveFrontendThemeSurface(e) === 'app').length +
    dashboardThemeCatalog.filter((e) => getEffectiveDashboardThemeSurface(e) === 'app').length;
  const dashboardThemePoolCount =
    themeCatalog.filter((e) => getEffectiveFrontendThemeSurface(e) === 'dashboard').length +
    dashboardThemeCatalog.filter((e) => getEffectiveDashboardThemeSurface(e) === 'dashboard').length;

  const filteredThemes = sortCatalogItemsByMode(
    themeCatalog.filter((entry) => {
      const surface = getEffectiveFrontendThemeSurface(entry);
      if (primarySection === 'themes' && themeSurface !== 'all' && surface !== themeSurface) {
        return false;
      }
      const effCat = resolveItemCategory(orgState, 'theme', entry.id, entry.category);
      const effTags = resolveItemTags(orgState, 'theme', entry.id, entry.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'theme', entry.id);
      if (!matchesStatus(safeActiveThemeId === entry.id, isPinned)) return false;
      return matchesSearch([
        entry.theme.manifest.name,
        entry.theme.manifest.description,
        effCat,
        effTags,
        surface,
      ]);
    }),
    (entry) => buildCatalogItemKey('theme', entry.id),
    (entry) => entry.theme.manifest.name,
    (entry) => safeActiveThemeId === entry.id,
    orgState,
    sortMode
  );

  const filteredDashboardThemes = sortCatalogItemsByMode(
    dashboardThemeCatalog.filter((entry) => {
      const surface = getEffectiveDashboardThemeSurface(entry);
      if (primarySection === 'themes' && themeSurface !== 'all' && surface !== themeSurface) {
        return false;
      }
      const effCat = resolveItemCategory(orgState, 'dashboard-theme', entry.id, entry.category);
      const effTags = resolveItemTags(orgState, 'dashboard-theme', entry.id, entry.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'dashboard-theme', entry.id);
      if (!matchesStatus(safeActiveDashThemeId === entry.id, isPinned)) return false;
      return matchesSearch([
        entry.theme.manifest.name,
        entry.theme.manifest.description,
        effCat,
        effTags,
        surface,
      ]);
    }),
    (entry) => buildCatalogItemKey('dashboard-theme', entry.id),
    (entry) => entry.theme.manifest.name,
    (entry) => safeActiveDashThemeId === entry.id,
    orgState,
    sortMode
  );

  const filteredDashboardPlugins = sortCatalogItemsByMode(
    dashboardPluginPool.filter((entry) => {
      const meta = getDashboardPluginMeta(entry.id);
      const defaultCat = meta?.category ?? entry.category;
      const defaultTags = meta?.tags ?? entry.tags;
      const effCat = resolveItemCategory(orgState, 'plugin', entry.id, defaultCat);
      const effTags = resolveItemTags(orgState, 'plugin', entry.id, defaultTags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'plugin', entry.id);
      if (!matchesStatus(safeEnabledPluginSet.has(entry.id), isPinned)) return false;
      return matchesSearch([
        entry.plugin.manifest.name,
        entry.plugin.manifest.description,
        effCat,
        effTags,
        'dashboard',
      ]);
    }),
    (entry) => buildCatalogItemKey('plugin', entry.id),
    (entry) => entry.plugin.manifest.name,
    (entry) => safeEnabledPluginSet.has(entry.id),
    orgState,
    sortMode
  );

  const filteredCorePlugins = sortCatalogItemsByMode(
    coreCatalog.filter((entry) => {
      const effCat = resolveItemCategory(orgState, 'core', entry.id, entry.category);
      const effTags = resolveItemTags(orgState, 'core', entry.id, entry.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'core', entry.id);
      if (!matchesStatus(safeEnabledCoreSet.has(entry.id), isPinned)) return false;
      return matchesSearch([
        entry.plugin.manifest.name,
        entry.plugin.manifest.description,
        effCat,
        entry.coreSubsystem,
        effTags,
      ]);
    }),
    (entry) => buildCatalogItemKey('core', entry.id),
    (entry) => entry.plugin.manifest.name,
    (entry) => safeEnabledCoreSet.has(entry.id),
    orgState,
    sortMode
  );

  const filteredMasters = sortCatalogItemsByMode(
    MASTER_PLUGIN_CATALOG.filter((m) => {
      const effCat = resolveItemCategory(orgState, 'master', m.id, m.category);
      const effTags = resolveItemTags(orgState, 'master', m.id, m.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'master', m.id);
      const isMasterActive = m.members.some((mem) => safeEnabledPluginSet.has(mem.pluginId));
      if (!matchesStatus(isMasterActive, isPinned)) return false;
      return matchesSearch([m.name, m.summary, m.description, effCat, effTags]);
    }),
    (m) => buildCatalogItemKey('master', m.id),
    (m) => m.name,
    (m) => m.members.some((mem) => safeEnabledPluginSet.has(mem.pluginId)),
    orgState,
    sortMode
  );

  const filteredWebsiteWidgets = sortCatalogItemsByMode(
    WEBSITE_WIDGET_CATALOG.filter((w) => {
      const effCat = resolveItemCategory(orgState, 'website-widget', w.id, w.category);
      const effTags = resolveItemTags(orgState, 'website-widget', w.id, w.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'website-widget', w.id);
      if (!matchesStatus(true, isPinned)) return false;
      return matchesSearch([w.title, w.description, effCat, effTags]);
    }),
    (w) => buildCatalogItemKey('website-widget', w.id),
    (w) => w.title,
    () => true,
    orgState,
    sortMode
  );

  const filteredDashboardWidgets = sortCatalogItemsByMode(
    DASHBOARD_WIDGET_CATALOG.filter((w) => {
      const effCat = resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category);
      const effTags = resolveItemTags(orgState, 'dashboard-widget', w.id, w.tags);
      if (categoryFilter !== 'All' && effCat !== categoryFilter) return false;
      if (activeTag && !itemMatchesTag(effTags, activeTag)) return false;
      const isPinned = resolveItemPinned(orgState, 'dashboard-widget', w.id);
      if (!matchesStatus(Boolean(safeDashWidgetMap.get(w.id)), isPinned)) return false;
      return matchesSearch([w.title, w.description, effCat, effTags]);
    }),
    (w) => buildCatalogItemKey('dashboard-widget', w.id),
    (w) => w.title,
    (w) => Boolean(safeDashWidgetMap.get(w.id)),
    orgState,
    sortMode
  );

  const isWidgetTab = primarySection === 'widgets';
  const isMasterTab = primarySection === 'master-plugins';
  const isAllOverview = primarySection === 'all' && allFilter === 'all';

  const filteredFrameworkPackagesCount = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return FRAMEWORK_PACKAGES_CATALOG.length;
    return FRAMEWORK_PACKAGES_CATALOG.filter(
      (pkg) =>
        pkg.name.toLowerCase().includes(q) ||
        pkg.description.toLowerCase().includes(q) ||
        pkg.category.toLowerCase().includes(q) ||
        pkg.tags.some((t) => t.toLowerCase().includes(q))
    ).length;
  }, [search]);

  const effectiveShowPlugins =
    (primarySection === 'plugins' && pluginSurface !== 'dashboard') ||
    (primarySection === 'all' && allFilter === 'plugins');
  const effectiveShowDashboardPlugins =
    primarySection === 'plugins' && pluginSurface === 'dashboard';
  const effectiveShowFrontendThemes =
    (primarySection === 'themes' && (themeSurface === 'all' || filteredThemes.length > 0 || (themeSurface !== 'dashboard' && filteredDashboardThemes.length === 0))) ||
    (primarySection === 'all' && allFilter === 'themes');
  const effectiveShowDashboardThemes =
    (primarySection === 'themes' && (themeSurface === 'all' || themeSurface === 'dashboard' || filteredDashboardThemes.length > 0)) ||
    (primarySection === 'all' && allFilter === 'themes');
  const effectiveShowMaster =
    primarySection === 'master-plugins' || (primarySection === 'all' && allFilter === 'master');
  const effectiveShowFrameworkPackages =
    primarySection === 'framework-packages' ||
    (primarySection === 'all' && allFilter === 'framework-packages');
  const effectiveShowWebsiteWidgets =
    (primarySection === 'widgets' && widgetSurface !== 'dashboard') ||
    (primarySection === 'all' && allFilter === 'widgets');
  const effectiveShowDashboardWidgets =
    (primarySection === 'widgets' && (widgetSurface === 'dashboard' || widgetSurface === 'all')) ||
    (primarySection === 'all' && allFilter === 'widgets');
  const effectiveShowCore =
    primarySection === 'core' || (primarySection === 'all' && allFilter === 'core');

  const totalCount =
    isAllOverview
      ? filteredPlugins.length +
        filteredThemes.length +
        filteredDashboardThemes.length +
        filteredMasters.length +
        filteredFrameworkPackagesCount +
        filteredWebsiteWidgets.length +
        filteredDashboardWidgets.length +
        filteredCorePlugins.length
      : effectiveShowFrameworkPackages
        ? filteredFrameworkPackagesCount
        : effectiveShowPlugins && !effectiveShowDashboardPlugins
          ? filteredPlugins.length
          : effectiveShowDashboardPlugins && !effectiveShowPlugins
            ? filteredDashboardPlugins.length
            : effectiveShowPlugins && effectiveShowDashboardPlugins
              ? filteredPlugins.length + filteredDashboardPlugins.length
              : effectiveShowFrontendThemes && !effectiveShowDashboardThemes
                ? filteredThemes.length
                : effectiveShowDashboardThemes && !effectiveShowFrontendThemes
                  ? filteredDashboardThemes.length
                  : effectiveShowFrontendThemes && effectiveShowDashboardThemes
                    ? filteredThemes.length + filteredDashboardThemes.length
                    : effectiveShowCore
                      ? filteredCorePlugins.length
                      : 0;
  const hasMore =
    !isAllOverview &&
    !isWidgetTab &&
    !isMasterTab &&
    !effectiveShowFrameworkPackages &&
    visibleCount < totalCount;

  const updateCatalogQuery = (next: {
    category?: string;
    q?: string;
    surface?: string;
    tag?: string;
    sort?: CatalogSortMode;
    status?: CatalogStatusFilter;
  }) => {
    const base = activeProjectId
      ? cmsRoutes.projectCatalog(activeProjectId, activeTab)
      : cmsRoutes.catalog(activeTab);
    const sp = new URLSearchParams();
    const cat = next.category !== undefined ? next.category : categoryFilter;
    const q = (next.q !== undefined ? next.q : search).trim();
    const surf = next.surface !== undefined ? next.surface : rawSurface;
    const tagVal = (next.tag !== undefined ? next.tag : activeTag).trim();
    const sortVal = next.sort !== undefined ? next.sort : sortMode;
    const statusVal = next.status !== undefined ? next.status : statusFilter;
    if (surf && surf !== 'all') sp.set('surface', surf);
    if (cat && cat !== 'All') sp.set('category', cat);
    if (tagVal) sp.set('tag', tagVal);
    if (sortVal && sortVal !== 'manual') sp.set('sort', sortVal);
    if (statusVal && statusVal !== 'all') sp.set('status', statusVal);
    if (q) sp.set('q', q);
    const qs = sp.toString();
    navigateWithValdevra(qs ? `${base}?${qs}` : base, { replace: true });
  };

  const handleSelectTag = (tag: string) => {
    updateCatalogQuery({ tag });
    setVisibleCount(PAGE_SIZE);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'All' ||
    Boolean(activeTag) ||
    statusFilter !== 'all' ||
    sortMode !== 'manual';

  const clearAllFilters = () => {
    updateCatalogQuery({ category: 'All', q: '', tag: '', status: 'all', sort: 'manual' });
    setVisibleCount(PAGE_SIZE);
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
  const activeProjectBucket = activeProjectId ? snapshot.projectData?.[activeProjectId] : undefined;
  const enabledPluginSet = new Set(
    activeProjectBucket ? activeProjectBucket.enabledPlugins : snapshot.enabledPlugins
  );
  const enabledCoreSet = new Set(snapshot.enabledCorePlugins ?? []);
  const dockedCoreSet = new Set(
    (snapshot.coreLinkedModules ?? []).filter((pid) => enabledCoreSet.has(pid))
  );
  const activeThemeId = activeProjectId
    ? (activeProjectBucket?.activeThemeId ?? '')
    : snapshot.activeThemeId;
  const activeThemeObj =
    kernel.getThemeById(activeThemeId) ?? kernel.getCatalogThemeEntry(activeThemeId)?.theme;
  const activeThemeName = activeThemeObj?.manifest.name ?? activeThemeId;
  const activeThemeLinkedSet = new Set(
    (activeProjectBucket
      ? (activeProjectBucket.themeLinkedPlugins?.[activeThemeId] ?? [])
      : (snapshot.themeLinkedPlugins?.[activeThemeId] ?? [])
    ).filter((pid) => enabledPluginSet.has(pid))
  );
  const activeDashboardThemeId = activeProjectId
    ? (activeProjectBucket?.activeDashboardThemeId ?? DEFAULT_DASHBOARD_THEME_ID)
    : (snapshot.activeDashboardThemeId || DEFAULT_DASHBOARD_THEME_ID);
  const activeDashboardThemeName =
    kernel.getDashboardThemeById(activeDashboardThemeId)?.manifest.name ?? activeDashboardThemeId;
  const activeDashboardLinkedSet = new Set(
    (activeProjectBucket
      ? (activeProjectBucket.dashboardThemeLinkedPlugins?.[activeDashboardThemeId] ?? [])
      : kernel.getDashboardThemeLinkedPlugins(activeDashboardThemeId)
    ).filter((pid) => enabledPluginSet.has(pid))
  );

  const categories =
    isAllOverview
      ? ['All']
      : effectiveShowPlugins && !effectiveShowDashboardPlugins
        ? [
            'All',
            ...Array.from(
              new Set(
                (pluginSurface === 'site-app' ? siteAppPluginPool : allStandardPlugins).map((c) =>
                  resolveItemCategory(orgState, 'plugin', c.id, c.category)
                )
              )
            ),
          ]
        : effectiveShowDashboardPlugins && !effectiveShowPlugins
          ? [
              'All',
              ...Array.from(
                new Set(
                  dashboardPluginPool.map((c) =>
                    resolveItemCategory(
                      orgState,
                      'plugin',
                      c.id,
                      getDashboardPluginMeta(c.id)?.category ?? c.category
                    )
                  )
                )
              ),
            ]
          : effectiveShowMaster
            ? Array.from(
                new Set([
                  ...getMasterPluginCategories(),
                  ...MASTER_PLUGIN_CATALOG.map((m) =>
                    resolveItemCategory(orgState, 'master', m.id, m.category)
                  ),
                  'AI Development',
                  'Social Ecosystem',
                ])
              )
            : primarySection === 'themes' || (primarySection === 'all' && allFilter === 'themes')
              ? [
                  'All',
                  ...Array.from(
                    new Set([
                      ...themeCatalog
                        .filter((c) =>
                          primarySection === 'themes' && themeSurface !== 'all'
                            ? getEffectiveFrontendThemeSurface(c) === themeSurface
                            : true
                        )
                        .map((c) => resolveItemCategory(orgState, 'theme', c.id, c.category)),
                      ...dashboardThemeCatalog
                        .filter((c) =>
                          primarySection === 'themes' && themeSurface !== 'all'
                            ? getEffectiveDashboardThemeSurface(c) === themeSurface
                            : true
                        )
                        .map((c) =>
                          resolveItemCategory(orgState, 'dashboard-theme', c.id, c.category)
                        ),
                    ])
                  ),
                ]
              : effectiveShowWebsiteWidgets && !effectiveShowDashboardWidgets
                ? [
                    'All',
                    ...Array.from(
                      new Set(
                        WEBSITE_WIDGET_CATALOG.map((w) =>
                          resolveItemCategory(orgState, 'website-widget', w.id, w.category)
                        )
                      )
                    ),
                  ]
                : effectiveShowDashboardWidgets && !effectiveShowWebsiteWidgets
                  ? [
                      'All',
                      ...Array.from(
                        new Set(
                          DASHBOARD_WIDGET_CATALOG.map((w) =>
                            resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category)
                          )
                        )
                      ),
                    ]
                  : effectiveShowWebsiteWidgets && effectiveShowDashboardWidgets
                    ? [
                        'All',
                        ...Array.from(
                          new Set([
                            ...WEBSITE_WIDGET_CATALOG.map((w) =>
                              resolveItemCategory(orgState, 'website-widget', w.id, w.category)
                            ),
                            ...DASHBOARD_WIDGET_CATALOG.map((w) =>
                              resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category)
                            ),
                          ])
                        ),
                      ]
                    : [
                        'All',
                        ...Array.from(
                          new Set(
                            coreCatalog.map((c) =>
                              resolveItemCategory(orgState, 'core', c.id, c.category)
                            )
                          )
                        ),
                      ];

  const allSectionTagLists: Array<readonly string[]> = [
    ...(primarySection === 'all' || effectiveShowPlugins
      ? allStandardPlugins.map((e) => resolveItemTags(orgState, 'plugin', e.id, e.tags))
      : []),
    ...(primarySection === 'all' || primarySection === 'themes'
      ? [
          ...themeCatalog.map((e) => resolveItemTags(orgState, 'theme', e.id, e.tags)),
          ...dashboardThemeCatalog.map((e) =>
            resolveItemTags(orgState, 'dashboard-theme', e.id, e.tags)
          ),
        ]
      : []),
    ...(primarySection === 'all' || effectiveShowMaster
      ? MASTER_PLUGIN_CATALOG.map((m) => resolveItemTags(orgState, 'master', m.id, m.tags))
      : []),
    ...(primarySection === 'all' || effectiveShowWebsiteWidgets
      ? WEBSITE_WIDGET_CATALOG.map((w) => resolveItemTags(orgState, 'website-widget', w.id, w.tags))
      : []),
    ...(primarySection === 'all' || effectiveShowDashboardWidgets
      ? DASHBOARD_WIDGET_CATALOG.map((w) =>
          resolveItemTags(orgState, 'dashboard-widget', w.id, w.tags)
        )
      : []),
    ...(primarySection === 'all' || effectiveShowCore
      ? coreCatalog.map((c) => resolveItemTags(orgState, 'core', c.id, c.tags))
      : []),
  ];
  const sectionTags = collectTagCounts(allSectionTagLists);
  const suggestedTags = sectionTags.map((t) => t.tag).slice(0, 24);
  const overrideCount = Object.keys(orgState.overrides).length;

  const allPluginCategories = Array.from(
    new Set(allStandardPlugins.map((c) => resolveItemCategory(orgState, 'plugin', c.id, c.category)))
  );
  const allThemeCategories = Array.from(
    new Set([
      ...themeCatalog.map((c) => resolveItemCategory(orgState, 'theme', c.id, c.category)),
      ...dashboardThemeCatalog.map((c) =>
        resolveItemCategory(orgState, 'dashboard-theme', c.id, c.category)
      ),
    ])
  );
  const allMasterCategories = Array.from(
    new Set([
      ...getMasterPluginCategories().filter((c) => c !== 'All'),
      ...MASTER_PLUGIN_CATALOG.map((m) => resolveItemCategory(orgState, 'master', m.id, m.category)),
      'AI Development',
      'Social Ecosystem',
    ])
  );
  const allWebsiteWidgetCategories = Array.from(
    new Set(
      WEBSITE_WIDGET_CATALOG.map((w) =>
        resolveItemCategory(orgState, 'website-widget', w.id, w.category)
      )
    )
  );
  const allDashboardWidgetCategories = Array.from(
    new Set(
      DASHBOARD_WIDGET_CATALOG.map((w) =>
        resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category)
      )
    )
  );
  const allCoreCategories = Array.from(
    new Set(coreCatalog.map((c) => resolveItemCategory(orgState, 'core', c.id, c.category)))
  );

  const allCatalogDescriptors: CatalogItemDescriptor[] = [
    ...allStandardPlugins.map((e) => ({
      key: buildCatalogItemKey('plugin', e.id),
      defaultTags: e.tags,
      defaultCategory: e.category,
    })),
    ...themeCatalog.map((e) => ({
      key: buildCatalogItemKey('theme', e.id),
      defaultTags: e.tags,
      defaultCategory: e.category,
    })),
    ...dashboardThemeCatalog.map((e) => ({
      key: buildCatalogItemKey('dashboard-theme', e.id),
      defaultTags: e.tags,
      defaultCategory: e.category,
    })),
    ...MASTER_PLUGIN_CATALOG.map((m) => ({
      key: buildCatalogItemKey('master', m.id),
      defaultTags: m.tags,
      defaultCategory: m.category,
    })),
    ...WEBSITE_WIDGET_CATALOG.map((w) => ({
      key: buildCatalogItemKey('website-widget', w.id),
      defaultTags: w.tags,
      defaultCategory: w.category,
    })),
    ...DASHBOARD_WIDGET_CATALOG.map((w) => ({
      key: buildCatalogItemKey('dashboard-widget', w.id),
      defaultTags: w.tags,
      defaultCategory: w.category,
    })),
    ...coreCatalog.map((c) => ({
      key: buildCatalogItemKey('core', c.id),
      defaultTags: c.tags,
      defaultCategory: c.category,
    })),
  ];

  const categoryCountMap = (() => {
    const map = new Map<string, number>();
    const bump = (cat: string) => map.set(cat, (map.get(cat) ?? 0) + 1);
    if (effectiveShowPlugins && !effectiveShowDashboardPlugins) {
      const pool = pluginSurface === 'site-app' ? siteAppPluginPool : allStandardPlugins;
      pool.forEach((c) => bump(resolveItemCategory(orgState, 'plugin', c.id, c.category)));
    } else if (effectiveShowDashboardPlugins && !effectiveShowPlugins) {
      dashboardPluginPool.forEach((c) =>
        bump(
          resolveItemCategory(
            orgState,
            'plugin',
            c.id,
            getDashboardPluginMeta(c.id)?.category ?? c.category
          )
        )
      );
    } else if (effectiveShowMaster) {
      MASTER_PLUGIN_CATALOG.forEach((m) =>
        bump(resolveItemCategory(orgState, 'master', m.id, m.category))
      );
    } else if (primarySection === 'themes' || (primarySection === 'all' && allFilter === 'themes')) {
      themeCatalog
        .filter((c) =>
          primarySection === 'themes' && themeSurface !== 'all'
            ? getEffectiveFrontendThemeSurface(c) === themeSurface
            : true
        )
        .forEach((c) => bump(resolveItemCategory(orgState, 'theme', c.id, c.category)));
      dashboardThemeCatalog
        .filter((c) =>
          primarySection === 'themes' && themeSurface !== 'all'
            ? getEffectiveDashboardThemeSurface(c) === themeSurface
            : true
        )
        .forEach((c) => bump(resolveItemCategory(orgState, 'dashboard-theme', c.id, c.category)));
    } else if (effectiveShowWebsiteWidgets && !effectiveShowDashboardWidgets) {
      WEBSITE_WIDGET_CATALOG.forEach((w) =>
        bump(resolveItemCategory(orgState, 'website-widget', w.id, w.category))
      );
    } else if (effectiveShowDashboardWidgets && !effectiveShowWebsiteWidgets) {
      DASHBOARD_WIDGET_CATALOG.forEach((w) =>
        bump(resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category))
      );
    } else if (effectiveShowWebsiteWidgets && effectiveShowDashboardWidgets) {
      WEBSITE_WIDGET_CATALOG.forEach((w) =>
        bump(resolveItemCategory(orgState, 'website-widget', w.id, w.category))
      );
      DASHBOARD_WIDGET_CATALOG.forEach((w) =>
        bump(resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category))
      );
    } else if (effectiveShowCore) {
      coreCatalog.forEach((c) => bump(resolveItemCategory(orgState, 'core', c.id, c.category)));
    }
    return map;
  })();
  const totalCategoryPoolCount = Array.from(categoryCountMap.values()).reduce((a, b) => a + b, 0);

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

  const switchSurface = (surface: string) => {
    setVisibleCount(PAGE_SIZE);
    const targetTab: CatalogTab =
      primarySection === 'themes'
        ? 'themes'
        : primarySection === 'plugins'
          ? 'plugins'
          : primarySection === 'widgets'
            ? 'widgets'
            : primarySection === 'all'
              ? 'all'
              : activeTab;
    const base = activeProjectId
      ? cmsRoutes.projectCatalog(activeProjectId, targetTab)
      : cmsRoutes.catalog(targetTab);
    const sp = new URLSearchParams();
    if (surface && surface !== 'all') sp.set('surface', surface);
    if (activeTag.trim()) sp.set('tag', activeTag.trim());
    if (sortMode !== 'manual') sp.set('sort', sortMode);
    if (statusFilter !== 'all') sp.set('status', statusFilter);
    if (search.trim()) sp.set('q', search.trim());
    const qs = sp.toString();
    navigateAdmin(qs ? `${base}?${qs}` : base);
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
    await activateThemeWithDependencies(kernel, themeId, {
      projectId: activeProjectId ?? undefined,
    });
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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5 text-slate-700" aria-hidden="true" />
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Catalog</h1>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Unified catalog for plugins, themes, master suites, packages, widgets, and Core SDK Pro modules. Organize tags, categories, and order manually.
            </p>
          </div>
          {canManage ? (
            <button
              type="button"
              onClick={() => {
                setArrangeMode((prev) => !prev);
                setConfirmResetAll(false);
              }}
              aria-pressed={arrangeMode}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                arrangeMode
                  ? 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              {arrangeMode ? 'Done Arranging' : 'Arrange'}
              {overrideCount > 0 && !arrangeMode ? (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 tabular-nums">
                  {overrideCount}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        {arrangeMode && canManage ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-950">
            <p className="min-w-0">
              <strong>Arrange Mode:</strong> Drag cards, use Top/↑/↓ buttons to reorder, or click <strong>Edit</strong> to change tags, display category, and theme surface.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTaxonomyModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100 cursor-pointer"
              >
                <Tag className="h-3 w-3" aria-hidden="true" />
                Manage Tags &amp; Layout
              </button>
              {overrideCount > 0 ? (
                confirmResetAll ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        resetAllCatalogOrganization();
                        setConfirmResetAll(false);
                        kernel.notify({ title: 'Catalog order & tag edits reset', variant: 'success' });
                      }}
                      className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                    >
                      Confirm Reset ({overrideCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(false)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset All
                  </button>
                )
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          ref={catalogTabListRef}
          role="tablist"
          aria-label="Catalog sections"
          className="valdevra-scroll-strip flex w-full sm:w-fit max-w-full overflow-x-auto flex-nowrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
        >
          {(
            [
              {
                id: 'all' as const,
                target: 'all' as CatalogTab,
                label: 'All',
                Icon: Store,
              },
              {
                id: 'plugins' as const,
                target: 'plugins' as CatalogTab,
                label: 'Plugins',
                Icon: Puzzle,
              },
              {
                id: 'themes' as const,
                target: 'themes' as CatalogTab,
                label: 'Themes',
                Icon: Palette,
              },
              {
                id: 'master-plugins' as const,
                target: 'master-plugins' as CatalogTab,
                label: 'Master',
                Icon: Boxes,
              },
              {
                id: 'framework-packages' as const,
                target: 'framework-packages' as CatalogTab,
                label: 'Packages',
                Icon: Package,
              },
              {
                id: 'widgets' as const,
                target: 'widgets' as CatalogTab,
                label: 'Widgets',
                Icon: Layers,
              },
              {
                id: 'core' as const,
                target: 'core' as CatalogTab,
                label: 'Core',
                Icon: Cpu,
              },
            ]
          ).map(({ id, target, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={primarySection === id}
              onClick={() => switchTab(target)}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                primarySection === id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Inner surface / type sub-tabs */}
        {primarySection === 'all' ? (
          <div
            role="tablist"
            aria-label="Filter catalog overview"
            className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `All (${allStandardPlugins.length + themeCatalog.length + dashboardThemeCatalog.length + MASTER_PLUGIN_CATALOG.length + FRAMEWORK_PACKAGES_CATALOG.length + WEBSITE_WIDGET_CATALOG.length + DASHBOARD_WIDGET_CATALOG.length + coreCatalog.length})` },
                { id: 'plugins', label: `Plugins (${allStandardPlugins.length})` },
                { id: 'themes', label: `Themes (${themeCatalog.length + dashboardThemeCatalog.length})` },
                { id: 'master', label: `Master (${MASTER_PLUGIN_CATALOG.length})` },
                { id: 'framework-packages', label: `Packages (${FRAMEWORK_PACKAGES_CATALOG.length})` },
                { id: 'widgets', label: `Widgets (${WEBSITE_WIDGET_CATALOG.length + DASHBOARD_WIDGET_CATALOG.length})` },
                { id: 'core', label: `Core (${coreCatalog.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={allFilter === opt.id}
                onClick={() => switchSurface(opt.id)}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  allFilter === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : null}

        {primarySection === 'themes' ? (
          <div
            role="tablist"
            aria-label="Theme types"
            className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `All Themes (${themeCatalog.length + dashboardThemeCatalog.length})` },
                { id: 'website', label: `Website (${websiteThemePoolCount})` },
                { id: 'app', label: `App (${appThemePoolCount})` },
                { id: 'dashboard', label: `Dashboard (${dashboardThemePoolCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={themeSurface === opt.id}
                onClick={() => switchSurface(opt.id)}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  themeSurface === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : null}

        {primarySection === 'plugins' ? (
          <div
            role="tablist"
            aria-label="Plugin types"
            className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `All Plugins (${allStandardPlugins.length})` },
                { id: 'site-app', label: `Website & App (${siteAppPluginPool.length})` },
                { id: 'dashboard', label: `Dashboard (${dashboardPluginPool.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={pluginSurface === opt.id}
                onClick={() => switchSurface(opt.id)}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  pluginSurface === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : null}

        {primarySection === 'widgets' ? (
          <div
            role="tablist"
            aria-label="Widget types"
            className="valdevra-scroll-strip flex flex-nowrap sm:flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `All Widgets (${WEBSITE_WIDGET_CATALOG.length + DASHBOARD_WIDGET_CATALOG.length})` },
                { id: 'website', label: `Website (${WEBSITE_WIDGET_CATALOG.length})` },
                { id: 'dashboard', label: `Dashboard (${DASHBOARD_WIDGET_CATALOG.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={widgetSurface === opt.id}
                onClick={() => switchSurface(opt.id)}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  widgetSurface === opt.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : null}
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

      {/* Filter, Tag, Status, Sort & Search Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3 min-w-0">
        <div className={`flex flex-col gap-3 lg:flex-row lg:items-start ${!effectiveShowFrameworkPackages && categories.length > 1 ? 'lg:justify-between' : 'lg:justify-end'} min-w-0`}>
          {!effectiveShowFrameworkPackages && categories.length > 1 ? (
            <div className="valdevra-scroll-strip flex min-w-0 flex-1 flex-nowrap sm:flex-wrap items-center gap-1.5">
              {categories.map((cat) => {
                const catCount =
                  cat === 'All' ? totalCategoryPoolCount : (categoryCountMap.get(cat) ?? 0);
                const isSelected = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      updateCatalogQuery({ category: cat });
                      setVisibleCount(PAGE_SIZE);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{cat}</span>
                    {catCount > 0 ? (
                      <span
                        className={`text-[10px] tabular-nums ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {catCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="hidden lg:block flex-1 self-center text-xs text-slate-500">
              {effectiveShowFrameworkPackages
                ? `Showing ${filteredFrameworkPackagesCount} inert package metadata entries (zero Studio runtime impact).`
                : `Showing ${totalCount} catalog items across Plugins, Themes, Master, Packages, Widgets, and Core.`}
            </p>
          )}

          <div className="relative w-full shrink-0 lg:w-64">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label={`Search ${primarySection === 'master-plugins' ? 'master' : primarySection === 'framework-packages' ? 'packages' : primarySection} catalog`}
              value={search}
              onChange={(e) => {
                updateCatalogQuery({ q: e.target.value });
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder={`Search ${primarySection === 'all' ? 'entire' : primarySection === 'master-plugins' ? 'master' : primarySection === 'framework-packages' ? 'packages' : primarySection} catalog...`}
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900"
            />
            {search ? (
              <button
                type="button"
                onClick={() => updateCatalogQuery({ q: '' })}
                aria-label="Clear search"
                className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Status Filter, Sort Mode & Clear Filters Row */}
        {!effectiveShowFrameworkPackages ? (
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <div className="valdevra-scroll-strip flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All Status' },
                { id: 'active', label: 'Active' },
                { id: 'inactive', label: 'Inactive' },
                { id: 'pinned', label: 'Pinned' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  updateCatalogQuery({ status: opt.id });
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-pressed={statusFilter === opt.id}
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Clear filters
              </button>
            ) : null}
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <span>Sort:</span>
              <select
                aria-label="Sort catalog items"
                value={sortMode}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isValidCatalogSortMode(val)) {
                    updateCatalogQuery({ sort: val });
                  }
                }}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800"
              >
                <option value="manual">Manual Order</option>
                <option value="name-asc">Name (A–Z)</option>
                <option value="name-desc">Name (Z–A)</option>
                <option value="active-first">Active First</option>
                <option value="pinned-first">Pinned First</option>
              </select>
            </label>
          </div>
        </div>
        ) : null}

        {/* Clickable Tag Filter Strip */}
        {!effectiveShowFrameworkPackages && sectionTags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1">
              <Tag className="h-3 w-3" aria-hidden="true" />
              Tags:
            </span>
            {activeTag ? (
              <button
                type="button"
                onClick={() => handleSelectTag('')}
                className="inline-flex items-center gap-1 rounded border border-slate-900 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
                title="Clear active tag filter"
              >
                {activeTag}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
            {(showAllTags ? sectionTags : sectionTags.slice(0, 10)).map(({ tag, count }) => {
              const isSelected = activeTag.toLowerCase() === tag.toLowerCase();
              if (isSelected) return null;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleSelectTag(tag)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  <span>{tag}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">{count}</span>
                </button>
              );
            })}
            {sectionTags.length > 10 ? (
              <button
                type="button"
                onClick={() => setShowAllTags((prev) => !prev)}
                className="px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
              >
                {showAllTags ? 'Less tags' : `+${sectionTags.length - 10} more`}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Tab 0: Unified All Catalog Overview */}
      {isAllOverview ? (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                { label: 'Plugins', count: filteredPlugins.length, tab: 'plugins' as CatalogTab, Icon: Puzzle },
                { label: 'Themes', count: filteredThemes.length + filteredDashboardThemes.length, tab: 'themes' as CatalogTab, Icon: Palette },
                { label: 'Master', count: filteredMasters.length, tab: 'master-plugins' as CatalogTab, Icon: Boxes },
                { label: 'Packages', count: filteredFrameworkPackagesCount, tab: 'framework-packages' as CatalogTab, Icon: Package },
                { label: 'Widgets', count: filteredWebsiteWidgets.length + filteredDashboardWidgets.length, tab: 'widgets' as CatalogTab, Icon: Layers },
                { label: 'Core', count: filteredCorePlugins.length, tab: 'core' as CatalogTab, Icon: Cpu },
              ] as const
            ).map(({ label, count, tab, Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => switchTab(tab)}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500">{label}</p>
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{count}</p>
                </div>
                <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </button>
            ))}
          </div>

          {totalCount === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No catalog items match your active filters.
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Filters
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {filteredThemes.length + filteredDashboardThemes.length > 0 ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Themes ({filteredThemes.length + filteredDashboardThemes.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('themes')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      View all themes
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredDashboardThemes.slice(0, search.trim() || activeTag ? 6 : 2).map((entry) => {
                      const effCat = resolveItemCategory(orgState, 'dashboard-theme', entry.id, entry.category);
                      const effTags = resolveItemTags(orgState, 'dashboard-theme', entry.id, entry.tags);
                      const effSurface = getEffectiveDashboardThemeSurface(entry);
                      const isPinned = resolveItemPinned(orgState, 'dashboard-theme', entry.id);
                      return (
                        <div
                          key={`all-dt-${entry.id}`}
                          onClick={() => switchTab(effSurface === 'dashboard' ? 'dashboard-themes' : 'themes')}
                          className={`flex flex-col justify-between gap-2 rounded-lg border bg-white p-4 text-left hover:border-slate-300 cursor-pointer ${
                            isPinned ? 'border-sky-300 ring-1 ring-sky-100' : 'border-slate-200'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">{entry.theme.manifest.name}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {isPinned ? (
                                  <span className="rounded bg-sky-700 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                    Pinned
                                  </span>
                                ) : null}
                                <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                                  {getCatalogThemeSurfaceLabel(effSurface)}
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{entry.theme.manifest.description}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat} · v{entry.theme.manifest.version}</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'dashboard-theme',
                                    id: entry.id,
                                    name: entry.theme.manifest.name,
                                    defaultCategory: entry.category,
                                    defaultTags: entry.tags,
                                    defaultThemeSurface: 'dashboard',
                                    availableCategories: allThemeCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${entry.theme.manifest.name}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                    {filteredThemes.slice(0, search.trim() || activeTag ? 6 : 4).map((entry) => {
                      const surf = getEffectiveFrontendThemeSurface(entry);
                      const effCat = resolveItemCategory(orgState, 'theme', entry.id, entry.category);
                      const effTags = resolveItemTags(orgState, 'theme', entry.id, entry.tags);
                      const isPinned = resolveItemPinned(orgState, 'theme', entry.id);
                      return (
                        <div
                          key={`all-t-${entry.id}`}
                          onClick={() => switchTab('themes')}
                          className={`flex flex-col justify-between gap-2 rounded-lg border bg-white p-4 text-left hover:border-slate-300 cursor-pointer ${
                            isPinned ? 'border-sky-300 ring-1 ring-sky-100' : 'border-slate-200'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">{entry.theme.manifest.name}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {isPinned ? (
                                  <span className="rounded bg-sky-700 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                    Pinned
                                  </span>
                                ) : null}
                                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                  surf === 'app'
                                    ? 'border-cyan-200 bg-cyan-50 text-cyan-800'
                                    : surf === 'dashboard'
                                      ? 'border-violet-200 bg-violet-50 text-violet-700'
                                      : 'border-slate-200 bg-slate-50 text-slate-700'
                                }`}>
                                  {getCatalogThemeSurfaceLabel(surf)}
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{entry.theme.manifest.description}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat} · v{entry.theme.manifest.version}</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'theme',
                                    id: entry.id,
                                    name: entry.theme.manifest.name,
                                    defaultCategory: entry.category,
                                    defaultTags: entry.tags,
                                    defaultThemeSurface: getCatalogThemeSurface(entry),
                                    availableCategories: allThemeCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${entry.theme.manifest.name}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {filteredPlugins.length > 0 ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Plugins ({filteredPlugins.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('plugins')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      View all plugins
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredPlugins.slice(0, search.trim() || activeTag ? 9 : 6).map((entry) => {
                      const effCat = resolveItemCategory(orgState, 'plugin', entry.id, entry.category);
                      const effTags = resolveItemTags(orgState, 'plugin', entry.id, entry.tags);
                      return (
                        <div
                          key={`all-p-${entry.id}`}
                          onClick={() => openPluginInspector(entry.id, 'catalog-plugins')}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-slate-300 cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">{entry.plugin.manifest.name}</span>
                              {isDashboardPluginId(entry.id) ? (
                                <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 shrink-0">
                                  Dashboard
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{entry.plugin.manifest.description}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat} · v{entry.plugin.manifest.version}</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'plugin',
                                    id: entry.id,
                                    name: entry.plugin.manifest.name,
                                    defaultCategory: entry.category,
                                    defaultTags: entry.tags,
                                    availableCategories: allPluginCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${entry.plugin.manifest.name}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {filteredMasters.length > 0 ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Master ({filteredMasters.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('master-plugins')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      View all master suites
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredMasters.slice(0, search.trim() || activeTag ? 10 : 6).map((m) => {
                      const effCat = resolveItemCategory(orgState, 'master', m.id, m.category);
                      const effTags = resolveItemTags(orgState, 'master', m.id, m.tags);
                      return (
                        <div
                          key={`all-m-${m.id}`}
                          onClick={() => switchTab('master-plugins')}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-slate-300 cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <span className="text-sm font-semibold text-slate-900 block truncate">{m.name}</span>
                            <p className="text-xs text-slate-600 line-clamp-2">{m.summary}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat} · {m.members.length} plugins</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'master',
                                    id: m.id,
                                    name: m.name,
                                    defaultCategory: m.category,
                                    defaultTags: m.tags,
                                    availableCategories: allMasterCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${m.name}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {filteredWebsiteWidgets.length + filteredDashboardWidgets.length > 0 ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Widgets ({filteredWebsiteWidgets.length + filteredDashboardWidgets.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('widgets')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      View all widgets
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredWebsiteWidgets.slice(0, activeTag ? 6 : 3).map((w) => {
                      const effCat = resolveItemCategory(orgState, 'website-widget', w.id, w.category);
                      const effTags = resolveItemTags(orgState, 'website-widget', w.id, w.tags);
                      return (
                        <div
                          key={`all-ww-${w.id}`}
                          onClick={() => switchTab('website-widgets')}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-slate-300 cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">{w.title}</span>
                              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 shrink-0">
                                Website
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{w.description}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat}</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'website-widget',
                                    id: w.id,
                                    name: w.title,
                                    defaultCategory: w.category,
                                    defaultTags: w.tags,
                                    availableCategories: allWebsiteWidgetCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${w.title}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                    {filteredDashboardWidgets.slice(0, activeTag ? 6 : 3).map((w) => {
                      const effCat = resolveItemCategory(orgState, 'dashboard-widget', w.id, w.category);
                      const effTags = resolveItemTags(orgState, 'dashboard-widget', w.id, w.tags);
                      return (
                        <div
                          key={`all-dw-${w.id}`}
                          onClick={() => switchTab('dashboard-widgets')}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-slate-300 cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">{w.title}</span>
                              <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 shrink-0">
                                Dashboard
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2">{w.description}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat}</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'dashboard-widget',
                                    id: w.id,
                                    name: w.title,
                                    defaultCategory: w.category,
                                    defaultTags: w.tags,
                                    availableCategories: allDashboardWidgetCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${w.title}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {filteredCorePlugins.length > 0 ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Core ({filteredCorePlugins.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => switchTab('core')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      View all core modules
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredCorePlugins.slice(0, search.trim() || activeTag ? 16 : 6).map((entry) => {
                      const effCat = resolveItemCategory(orgState, 'core', entry.id, entry.category);
                      const effTags = resolveItemTags(orgState, 'core', entry.id, entry.tags);
                      return (
                        <div
                          key={`all-c-${entry.id}`}
                          onClick={() => openPluginInspector(entry.id, 'catalog-core')}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-slate-300 cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <span className="text-sm font-semibold text-slate-900 block truncate">{entry.plugin.manifest.name}</span>
                            <p className="text-xs text-slate-600 line-clamp-2">{entry.plugin.manifest.description}</p>
                            <CatalogTagChips tags={effTags} activeTag={activeTag} onSelectTag={handleSelectTag} maxVisible={3} />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">{effCat} · v{entry.plugin.manifest.version}</span>
                            {canManage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOrganizerTarget({
                                    kind: 'core',
                                    id: entry.id,
                                    name: entry.plugin.manifest.name,
                                    defaultCategory: entry.category,
                                    defaultTags: entry.tags,
                                    availableCategories: allCoreCategories,
                                    suggestedTags,
                                  });
                                }}
                                aria-label={`Edit tags and category for ${entry.plugin.manifest.name}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                <Tag className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {/* Tab 1: Plugin Catalog */}
      {effectiveShowPlugins ? (
        <div className="space-y-4">
          <CatalogSnapshotBar
            kernel={kernel}
            kind="plugin"
            label="Plugins"
            items={filteredPlugins.map((e) => buildPluginInput(e, 'plugin'))}
            snapshots={snapshots}
          />
          {visiblePlugins.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No plugins match your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {(() => {
              const pluginOrderedKeys = filteredPlugins.map((e) => buildCatalogItemKey('plugin', e.id));
              return visiblePlugins.map((entry, idx) => {
              const { plugin } = entry;
              const id = entry.id;
              const itemKey = buildCatalogItemKey('plugin', id);
              const effCat = resolveItemCategory(orgState, 'plugin', id, entry.category);
              const effTags = resolveItemTags(orgState, 'plugin', id, entry.tags);
              const isPinned = resolveItemPinned(orgState, 'plugin', id);
              const inAccount = userPluginIds.includes(id);
              const isActive = enabledPluginSet.has(id);
              const isHidden = hiddenPluginIds.includes(id);
              const isLinkedToActiveTheme = activeThemeLinkedSet.has(id);
              const snapshotInput = buildPluginInput(entry, 'plugin');
              const openEditor = () =>
                setOrganizerTarget({
                  kind: 'plugin',
                  id,
                  name: plugin.manifest.name,
                  defaultCategory: entry.category,
                  defaultTags: entry.tags,
                  availableCategories: categories,
                  suggestedTags,
                });

              return (
                <div
                  key={id}
                  data-catalog-item="plugin"
                  draggable={arrangeMode && canManage}
                  onDragStart={() => arrangeMode && setDragKey(itemKey)}
                  onDragOver={(e) => {
                    if (arrangeMode && dragKey && dragKey !== itemKey) {
                      e.preventDefault();
                      if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverKey === itemKey) setDragOverKey(null);
                  }}
                  onDrop={(e) => {
                    if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                    e.preventDefault();
                    saveCatalogOrganizationState(
                      reorderCatalogItemsByDrop(orgState, pluginOrderedKeys, dragKey, itemKey)
                    );
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow ${
                    dragOverKey === itemKey
                      ? 'border-sky-500 ring-2 ring-sky-400/60'
                      : isPinned
                        ? 'border-sky-300 ring-1 ring-sky-100'
                        : 'border-slate-200'
                  } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                    dragKey === itemKey ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-3">
                    {arrangeMode && canManage ? (
                      <CatalogArrangeControls
                        label={plugin.manifest.name}
                        position={idx}
                        total={filteredPlugins.length}
                        pinned={isPinned}
                        onMoveUp={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, pluginOrderedKeys, itemKey, 'up')
                          )
                        }
                        onMoveDown={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, pluginOrderedKeys, itemKey, 'down')
                          )
                        }
                        onPinTop={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, pluginOrderedKeys, itemKey, 'top')
                          )
                        }
                        onEdit={openEditor}
                      />
                    ) : null}
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={snapshotInput}
                      snapshotRecord={snapshots[buildSnapshotKey('plugin', id)]}
                      compact
                    />
                    <div className="space-y-2">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h2 className="text-base font-semibold text-slate-900">{plugin.manifest.name}</h2>
                          {isDashboardPluginId(id) ? (
                            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                              Dashboard Plugin
                            </span>
                          ) : null}
                        </div>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={openEditor}
                            title={`Edit tags & category for ${plugin.manifest.name}`}
                            aria-label={`Edit tags and category for ${plugin.manifest.name}`}
                            className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
                          >
                            <Tag className="h-3 w-3" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {effCat} · <span className="font-mono">v{plugin.manifest.version}</span> ·{' '}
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
                    <CatalogTagChips
                      tags={effTags}
                      activeTag={activeTag}
                      onSelectTag={handleSelectTag}
                      maxVisible={5}
                    />
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                    <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
                      {!inAccount ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Add ${plugin.manifest.name} to My Account`}
                          title={`Add ${plugin.manifest.name} to My Account`}
                          onClick={async () => {
                            await kernel.addPluginToAccount(id);
                            void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Add
                        </button>
                      ) : !entry.isCore ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${plugin.manifest.name}`}
                          onClick={() =>
                            void (activeProjectId
                              ? kernel.toggleProjectPlugin(activeProjectId, id, !isActive)
                              : isActive
                                ? kernel.deactivatePlugin(id)
                                : kernel.activatePlugin(id))
                          }
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                            isActive
                              ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      ) : (
                        <span className="shrink-0 text-[11px] font-medium text-slate-500 whitespace-nowrap">Core</span>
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
                              aria-label={`Open ${plugin.manifest.name} settings inside ${activeDashboardThemeName}`}
                              title={`Open ${plugin.manifest.name} settings inside ${activeDashboardThemeName}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              In Dashboard
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canManage}
                              aria-label={`Install ${plugin.manifest.name} in ${activeDashboardThemeName}`}
                              title={`Install, activate, and show settings inside ${activeDashboardThemeName}`}
                              onClick={async () => {
                                if (activeProjectId) {
                                  await kernel.activatePluginFromDashboardThemeInProject(
                                    activeProjectId,
                                    activeDashboardThemeId,
                                    id
                                  );
                                } else {
                                  await kernel.activatePluginFromDashboardTheme(
                                    activeDashboardThemeId,
                                    id
                                  );
                                }
                                void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
                              }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-1.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                            >
                              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Dashboard
                            </button>
                          )
                        ) : isLinkedToActiveTheme ? (
                          <button
                            type="button"
                            onClick={() => openThemeDrawer(activeThemeId)}
                            aria-label={`Open ${activeThemeName} settings for ${plugin.manifest.name}`}
                            title={`Open ${activeThemeName} settings to manage this linked plugin`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            In Theme
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canManage}
                            aria-label={`Install ${plugin.manifest.name} in ${activeThemeName}`}
                            title={`Install, activate, and show settings inside ${activeThemeName}`}
                            onClick={async () => {
                              if (activeProjectId) {
                                await kernel.activatePluginFromThemeInProject(
                                  activeProjectId,
                                  activeThemeId,
                                  id
                                );
                              } else {
                                await kernel.activatePluginFromTheme(activeThemeId, id);
                              }
                              void autoCaptureComponentFeaturedImage(kernel, snapshotInput, { quiet: true, isAutoTrigger: true });
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                          >
                            <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Theme
                          </button>
                        )
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Settings for ${plugin.manifest.name}`}
                        title={`Configure ${plugin.manifest.name} settings`}
                        onClick={() => openPluginInspector(id, 'catalog-plugins')}
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {inAccount && !entry.isCore ? (
                        <>
                          <button
                            type="button"
                            disabled={!canManage}
                            aria-label={`${isHidden ? 'Show' : 'Hide'} ${plugin.manifest.name}`}
                            onClick={() =>
                              void (isHidden
                                ? kernel.unhidePluginForUser(id)
                                : kernel.hidePluginForUser(id))
                            }
                            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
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
                            title={`Remove ${plugin.manifest.name} from account`}
                            onClick={() => void kernel.removePluginFromAccount(id)}
                            className="inline-flex items-center justify-center rounded-md border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : null}
                    </div>
                    </div>
                  </div>
                </div>
              );
            });
            })()}
          </div>
          )}
        </div>
      ) : null}

      {/* Tab 2: Theme Catalog (Website & App) */}
      {effectiveShowFrontendThemes ? (
        <div className="space-y-4">
          <CatalogSnapshotBar
            kernel={kernel}
            kind="website-theme"
            label="Themes"
            items={filteredThemes.map((e) => buildThemeInput(e))}
            snapshots={snapshots}
          />

        {visibleThemes.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No {themeSurface === 'app' ? 'app ' : themeSurface === 'website' ? 'website ' : ''}themes match your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {(() => {
              const themeOrderedKeys = filteredThemes.map((e) => buildCatalogItemKey('theme', e.id));
              return visibleThemes.map((entry, idx) => {
              const { theme } = entry;
              const itemKey = buildCatalogItemKey('theme', entry.id);
              const effCat = resolveItemCategory(orgState, 'theme', entry.id, entry.category);
              const effTags = resolveItemTags(orgState, 'theme', entry.id, entry.tags);
              const effSurface = getEffectiveFrontendThemeSurface(entry);
              const isPinned = resolveItemPinned(orgState, 'theme', entry.id);
              const inAccount = userThemeIds.includes(entry.id);
              const isActive = activeThemeId === entry.id;
              const themeSnapInput = buildThemeInput(entry);
              const openEditor = () =>
                setOrganizerTarget({
                  kind: 'theme',
                  id: entry.id,
                  name: theme.manifest.name,
                  defaultCategory: entry.category,
                  defaultTags: entry.tags,
                  defaultThemeSurface: getCatalogThemeSurface(entry),
                  availableCategories: categories,
                  suggestedTags,
                });

              return (
                <div
                  key={entry.id}
                  data-catalog-item="theme"
                  draggable={arrangeMode && canManage}
                  onDragStart={() => arrangeMode && setDragKey(itemKey)}
                  onDragOver={(e) => {
                    if (arrangeMode && dragKey && dragKey !== itemKey) {
                      e.preventDefault();
                      if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverKey === itemKey) setDragOverKey(null);
                  }}
                  onDrop={(e) => {
                    if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                    e.preventDefault();
                    saveCatalogOrganizationState(
                      reorderCatalogItemsByDrop(orgState, themeOrderedKeys, dragKey, itemKey)
                    );
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow ${
                    dragOverKey === itemKey
                      ? 'border-sky-500 ring-2 ring-sky-400/60'
                      : isPinned
                        ? 'border-sky-300 ring-1 ring-sky-100'
                        : 'border-slate-200'
                  } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                    dragKey === itemKey ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-3">
                    {arrangeMode && canManage ? (
                      <CatalogArrangeControls
                        label={theme.manifest.name}
                        position={idx}
                        total={filteredThemes.length}
                        pinned={isPinned}
                        onMoveUp={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, themeOrderedKeys, itemKey, 'up')
                          )
                        }
                        onMoveDown={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, themeOrderedKeys, itemKey, 'down')
                          )
                        }
                        onPinTop={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, themeOrderedKeys, itemKey, 'top')
                          )
                        }
                        onEdit={openEditor}
                      />
                    ) : null}
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={themeSnapInput}
                      snapshotRecord={snapshots[buildSnapshotKey('website-theme', entry.id)]}
                    />
                    <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-slate-900">{theme.manifest.name}</h2>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            effSurface === 'app'
                              ? 'border-cyan-200 bg-cyan-50 text-cyan-800'
                              : effSurface === 'dashboard'
                                ? 'border-violet-200 bg-violet-50 text-violet-700'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}>
                            {getCatalogThemeSurfaceLabel(effSurface)}
                          </span>
                          {canManage ? (
                            <button
                              type="button"
                              onClick={openEditor}
                              title={`Edit tags & category for ${theme.manifest.name}`}
                              aria-label={`Edit tags and category for ${theme.manifest.name}`}
                              className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Tag className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {effCat} · <span className="font-mono">v{theme.manifest.version}</span> ·{' '}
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
                          activeProjectBucket ? activeProjectBucket.enabledPlugins : snapshot.enabledPlugins,
                          activeProjectBucket
                            ? (activeProjectBucket.themeLinkedPlugins?.[entry.id] ?? [])
                            : (snapshot.themeLinkedPlugins?.[entry.id] ?? [])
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
                        return parts.join(' · ');
                      })()}
                    </p>
                    <CatalogTagChips
                      tags={effTags}
                      activeTag={activeTag}
                      onSelectTag={handleSelectTag}
                      maxVisible={5}
                    />
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                    <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
                      {!inAccount ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Add ${theme.manifest.name} to My Account`}
                          title={`Add ${theme.manifest.name} to My Account`}
                          onClick={async () => {
                            await kernel.addThemeToAccount(entry.id);
                            void autoCaptureComponentFeaturedImage(kernel, themeSnapInput, { quiet: true, isAutoTrigger: true });
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Add
                        </button>
                      ) : !isActive ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Activate ${theme.manifest.name}`}
                          onClick={() => void handleActivateTheme(entry.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          Activate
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Preview
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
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
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}

                      <button
                        type="button"
                        aria-label={`Settings for ${theme.manifest.name}`}
                        title={`Configure ${theme.manifest.name} settings`}
                        onClick={() => openThemeDrawer(entry.id)}
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {inAccount && !entry.isCore && !isActive ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Remove ${theme.manifest.name} from account`}
                          title={`Remove ${theme.manifest.name} from account`}
                          onClick={() => void kernel.removeThemeFromAccount(entry.id)}
                          className="inline-flex items-center justify-center rounded-md border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    </div>
                  </div>
                </div>
              );
            });
            })()}
          </div>
        )}
        </div>
      ) : null}

      {/* Tab 2b: Dashboard Themes Catalog */}
      {effectiveShowDashboardThemes ? (() => {
        const installedDashIds = kernel.getUserDashboardThemeIds();
        const activeDashId = activeDashboardThemeId;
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
            {(() => {
              const dashThemeOrderedKeys = filteredDashboardThemes.map((e) =>
                buildCatalogItemKey('dashboard-theme', e.id)
              );
              return visibleDashboardThemes.map((entry, idx) => {
              const dt = entry.theme;
              const itemKey = buildCatalogItemKey('dashboard-theme', entry.id);
              const effCat = resolveItemCategory(orgState, 'dashboard-theme', entry.id, entry.category);
              const effTags = resolveItemTags(orgState, 'dashboard-theme', entry.id, entry.tags);
              const effSurface = getEffectiveDashboardThemeSurface(entry);
              const isPinned = resolveItemPinned(orgState, 'dashboard-theme', entry.id);
              const isInstalled = installedDashIds.includes(entry.id);
              const isDashActive = activeDashId === entry.id;
              const isPreviewing = previewDashboardThemeId === entry.id;
              const dashSnapInput = buildDashboardThemeInput(entry);
              const dashDeps = resolveDashboardThemeDependencies(
                kernel,
                entry.id,
                activeProjectId ? { projectId: activeProjectId } : undefined
              );
              const hasPendingDeps =
                dashDeps.missingRequiredIds.length > 0 || dashDeps.missingOptionalIds.length > 0;
              const requiredCount = dashDeps.orderedRequiredIds.length;
              const optionalCount = dashDeps.optionalIds.length;
              const masterCount = dashDeps.masterPluginIds.length;
              const openEditor = () =>
                setOrganizerTarget({
                  kind: 'dashboard-theme',
                  id: entry.id,
                  name: dt.manifest.name,
                  defaultCategory: entry.category,
                  defaultTags: entry.tags,
                  defaultThemeSurface: 'dashboard',
                  availableCategories: categories,
                  suggestedTags,
                });

              return (
                <div
                  key={entry.id}
                  data-catalog-item="dashboard-theme"
                  draggable={arrangeMode && canManage}
                  onDragStart={() => arrangeMode && setDragKey(itemKey)}
                  onDragOver={(e) => {
                    if (arrangeMode && dragKey && dragKey !== itemKey) {
                      e.preventDefault();
                      if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverKey === itemKey) setDragOverKey(null);
                  }}
                  onDrop={(e) => {
                    if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                    e.preventDefault();
                    saveCatalogOrganizationState(
                      reorderCatalogItemsByDrop(orgState, dashThemeOrderedKeys, dragKey, itemKey)
                    );
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  onDragEnd={() => {
                    setDragKey(null);
                    setDragOverKey(null);
                  }}
                  className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow ${
                    dragOverKey === itemKey
                      ? 'border-sky-500 ring-2 ring-sky-400/60'
                      : isPinned
                        ? 'border-sky-300 ring-1 ring-sky-100'
                        : 'border-slate-200'
                  } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                    dragKey === itemKey ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-3">
                    {arrangeMode && canManage ? (
                      <CatalogArrangeControls
                        label={dt.manifest.name}
                        position={idx}
                        total={filteredDashboardThemes.length}
                        pinned={isPinned}
                        onMoveUp={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, dashThemeOrderedKeys, itemKey, 'up')
                          )
                        }
                        onMoveDown={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, dashThemeOrderedKeys, itemKey, 'down')
                          )
                        }
                        onPinTop={() =>
                          saveCatalogOrganizationState(
                            moveCatalogItem(orgState, dashThemeOrderedKeys, itemKey, 'top')
                          )
                        }
                        onEdit={openEditor}
                      />
                    ) : null}
                    <FeaturedImageBanner
                      kernel={kernel}
                      input={dashSnapInput}
                      snapshotRecord={snapshots[buildSnapshotKey('dashboard-theme', entry.id)]}
                      fallback={<DashboardThemePreviewMini theme={dt} active={isDashActive} fillContainer />}
                    />
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h2 className="text-base font-semibold text-slate-900">
                            {dt.manifest.name}
                          </h2>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            effSurface === 'app'
                              ? 'border-cyan-200 bg-cyan-50 text-cyan-800'
                              : effSurface === 'website'
                                ? 'border-slate-200 bg-slate-50 text-slate-700'
                                : 'border-violet-200 bg-violet-50 text-violet-700'
                          }`}>
                            {getCatalogThemeSurfaceLabel(effSurface)}
                          </span>
                          {canManage ? (
                            <button
                              type="button"
                              onClick={openEditor}
                              title={`Edit tags & category for ${dt.manifest.name}`}
                              aria-label={`Edit tags and category for ${dt.manifest.name}`}
                              className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Tag className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">
                          v{dt.manifest.version}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {effCat} ·{' '}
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
                        {masterCount > 0 ? (
                          <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700">
                            {masterCount} master engine{masterCount === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </div>
                      <CatalogTagChips
                        tags={effTags}
                        activeTag={activeTag}
                        onSelectTag={handleSelectTag}
                        maxVisible={5}
                        className="mt-2"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                    <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
                      {!isInstalled ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          title={requiredCount > 0 ? 'Install & Setup' : 'Install Theme'}
                          onClick={async () => {
                            await kernel.addDashboardThemeToAccount(entry.id);
                            void autoCaptureComponentFeaturedImage(kernel, dashSnapInput, { quiet: true, isAutoTrigger: true });
                            if (dashDeps.orderedRequiredIds.length > 0) {
                              setDashApprovalModal({ theme: dt, mode: 'activate' });
                            }
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Install
                        </button>
                      ) : !isDashActive ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          onClick={async () => {
                            if (hasPendingDeps) {
                              setDashApprovalModal({ theme: dt, mode: 'activate' });
                              return;
                            }
                            setPreviewDashboardThemeId(null);
                            await activateDashboardThemeWithDependencies(kernel, entry.id, {
                              projectId: activeProjectId ?? undefined,
                            });
                          }}
                          className="inline-flex shrink-0 items-center rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          Activate
                        </button>
                      ) : (
                        <span className="shrink-0 text-[11px] font-semibold text-emerald-700 px-1 whitespace-nowrap">Active</span>
                      )}

                      <button
                        type="button"
                        onClick={() => setPreviewDashboardThemeId(isPreviewing ? null : entry.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                          isPreviewing
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {isPreviewing ? 'Exit' : 'Preview'}
                      </button>

                      <button
                        type="button"
                        aria-label={`Configure ${dt.manifest.name}`}
                        title={`Configure ${dt.manifest.name}`}
                        onClick={() =>
                          navigateAdmin(
                            activeProjectId
                              ? cmsRoutes.projectDashboardThemeSettings(activeProjectId, entry.id)
                              : cmsRoutes.catalogDashboardTheme(entry.id, undefined, {
                                  from: 'catalog-dashboard-themes',
                                })
                          )
                        }
                        className="inline-flex shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {isInstalled && !isDashActive && !dt.manifest.isCoreFallback && entry.id !== DEFAULT_DASHBOARD_THEME_ID ? (
                        <button
                          type="button"
                          disabled={!canManage}
                          aria-label={`Remove ${dt.manifest.name} from account`}
                          title={`Remove ${dt.manifest.name} from account`}
                          onClick={() => void kernel.removeDashboardThemeFromAccount(entry.id)}
                          className="inline-flex shrink-0 items-center justify-center rounded-md border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {requiredCount > 0
                        ? `${dashDeps.activeLinkedIds.length}/${requiredCount} req`
                        : `${optionalCount} opt`}
                    </span>
                  </div>
                </div>
              );
            });
            })()}
          </div>
            )}
          </div>
        );
      })() : null}

      {/* Tab 2c: Dashboard Plugins Catalog */}
      {effectiveShowDashboardPlugins && pluginSurface === 'dashboard' ? (() => {
        const activeDashId = activeDashboardThemeId;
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
              {(() => {
                const dpOrderedKeys = filteredDashboardPlugins.map((e) =>
                  buildCatalogItemKey('plugin', e.id)
                );
                return visibleDashboardPlugins.map((entry, idx) => {
                const { plugin, id } = entry;
                const itemKey = buildCatalogItemKey('plugin', id);
                const meta = getDashboardPluginMeta(id);
                const defaultCat = meta?.category ?? entry.category;
                const defaultTags = meta?.tags ?? entry.tags;
                const effCat = resolveItemCategory(orgState, 'plugin', id, defaultCat);
                const effTags = resolveItemTags(orgState, 'plugin', id, defaultTags);
                const isPinned = resolveItemPinned(orgState, 'plugin', id);
                const inAccount = userPluginIds.includes(id);
                const isActive = enabledPluginSet.has(id);
                const isLinked = linkedDashSet.has(id);
                const matchesCurrentDash = activeDashTheme
                  ? (meta?.compatibleDashboardTypes.includes(activeDashTheme.manifest.homePreset) ?? false)
                  : false;
                const dashPluginSnapInput = buildPluginInput(entry, 'dashboard-plugin');
                const openEditor = () =>
                  setOrganizerTarget({
                    kind: 'plugin',
                    id,
                    name: plugin.manifest.name,
                    defaultCategory: defaultCat,
                    defaultTags,
                    availableCategories: categories,
                    suggestedTags,
                  });

                return (
                  <div
                    key={id}
                    data-catalog-item="dashboard-plugin"
                    draggable={arrangeMode && canManage}
                    onDragStart={() => arrangeMode && setDragKey(itemKey)}
                    onDragOver={(e) => {
                      if (arrangeMode && dragKey && dragKey !== itemKey) {
                        e.preventDefault();
                        if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === itemKey) setDragOverKey(null);
                    }}
                    onDrop={(e) => {
                      if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                      e.preventDefault();
                      saveCatalogOrganizationState(
                        reorderCatalogItemsByDrop(orgState, dpOrderedKeys, dragKey, itemKey)
                      );
                      setDragKey(null);
                      setDragOverKey(null);
                    }}
                    onDragEnd={() => {
                      setDragKey(null);
                      setDragOverKey(null);
                    }}
                    className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow ${
                      dragOverKey === itemKey
                        ? 'border-sky-500 ring-2 ring-sky-400/60'
                        : isPinned
                          ? 'border-sky-300 ring-1 ring-sky-100'
                          : isLinked
                            ? 'border-emerald-300'
                            : 'border-slate-200'
                    } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                      dragKey === itemKey ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="space-y-3">
                      {arrangeMode && canManage ? (
                        <CatalogArrangeControls
                          label={plugin.manifest.name}
                          position={idx}
                          total={filteredDashboardPlugins.length}
                          pinned={isPinned}
                          onMoveUp={() =>
                            saveCatalogOrganizationState(
                              moveCatalogItem(orgState, dpOrderedKeys, itemKey, 'up')
                            )
                          }
                          onMoveDown={() =>
                            saveCatalogOrganizationState(
                              moveCatalogItem(orgState, dpOrderedKeys, itemKey, 'down')
                            )
                          }
                          onPinTop={() =>
                            saveCatalogOrganizationState(
                              moveCatalogItem(orgState, dpOrderedKeys, itemKey, 'top')
                            )
                          }
                          onEdit={openEditor}
                        />
                      ) : null}
                      <FeaturedImageBanner
                        kernel={kernel}
                        input={dashPluginSnapInput}
                        snapshotRecord={snapshots[buildSnapshotKey('dashboard-plugin', id)]}
                        compact
                      />
                      <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold text-slate-900">
                            {plugin.manifest.name}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {effCat} ·{' '}
                            <span className="font-mono">v{plugin.manifest.version}</span>
                            {matchesCurrentDash ? (
                              <span className="font-semibold text-emerald-700"> · Best fit</span>
                            ) : null}
                          </p>
                        </div>
                        {canManage ? (
                          <button
                            type="button"
                            onClick={openEditor}
                            title={`Edit tags & category for ${plugin.manifest.name}`}
                            aria-label={`Edit tags and category for ${plugin.manifest.name}`}
                            className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
                          >
                            <Tag className="h-3 w-3" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {meta?.summary ?? plugin.manifest.description}
                      </p>
                      <CatalogTagChips
                        tags={effTags}
                        activeTag={activeTag}
                        onSelectTag={handleSelectTag}
                        maxVisible={5}
                      />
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

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                      <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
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
                              title="Open inside Dashboard Theme Settings"
                              className="inline-flex shrink-0 items-center rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                            >
                              Settings
                            </button>
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() =>
                                void kernel.unlinkPluginFromDashboardTheme(activeDashId, id, {
                                  deactivate: true,
                                })
                              }
                              className="inline-flex shrink-0 items-center rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                            >
                              Deactivate
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!canManage}
                            title={isActive ? 'Link to Dashboard' : inAccount ? 'Activate & Link' : 'Install & Link'}
                            onClick={async () => {
                              await kernel.activatePluginFromDashboardTheme(activeDashId, id);
                              void autoCaptureComponentFeaturedImage(kernel, dashPluginSnapInput, { quiet: true, isAutoTrigger: true });
                            }}
                            className="inline-flex shrink-0 items-center rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                          >
                            {isActive ? 'Link' : inAccount ? 'Activate & Link' : 'Install & Link'}
                          </button>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Settings for ${plugin.manifest.name}`}
                          title={`Configure ${plugin.manifest.name} settings`}
                          onClick={() => openPluginInspector(id, 'catalog-dashboard-plugins')}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {inAccount && !isLinked && !isActive && !entry.isCore ? (
                          <button
                            type="button"
                            disabled={!canManage}
                            aria-label={`Remove ${plugin.manifest.name} from account`}
                            title={`Remove ${plugin.manifest.name} from account`}
                            onClick={() => void kernel.removePluginFromAccount(id)}
                            className="inline-flex items-center justify-center rounded-md border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      </div>
                    </div>
                  </div>
                );
              });
              })()}
            </div>
          </div>
        );
      })() : null}

      {/* Tab 3: Core Catalog (Core SDK Pro Only) */}
      {effectiveShowCore ? (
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
              {(() => {
                const coreOrderedKeys = filteredCorePlugins.map((e) =>
                  buildCatalogItemKey('core', e.id)
                );
                return visibleCorePlugins.map((entry, idx) => {
                const { plugin } = entry;
                const id = entry.id;
                const itemKey = buildCatalogItemKey('core', id);
                const effCat = resolveItemCategory(orgState, 'core', id, entry.category);
                const effTags = resolveItemTags(orgState, 'core', id, entry.tags);
                const isPinned = resolveItemPinned(orgState, 'core', id);
                const isActive = enabledCoreSet.has(id);
                const isDocked = dockedCoreSet.has(id);
                const coreSnapInput = buildCoreInput(entry);
                const openEditor = () =>
                  setOrganizerTarget({
                    kind: 'core',
                    id,
                    name: plugin.manifest.name,
                    defaultCategory: entry.category,
                    defaultTags: entry.tags,
                    availableCategories: categories,
                    suggestedTags,
                  });

                return (
                  <div
                    key={id}
                    data-catalog-item="core-plugin"
                    draggable={arrangeMode && canManage}
                    onDragStart={() => arrangeMode && setDragKey(itemKey)}
                    onDragOver={(e) => {
                      if (arrangeMode && dragKey && dragKey !== itemKey) {
                        e.preventDefault();
                        if (dragOverKey !== itemKey) setDragOverKey(itemKey);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === itemKey) setDragOverKey(null);
                    }}
                    onDrop={(e) => {
                      if (!arrangeMode || !dragKey || dragKey === itemKey) return;
                      e.preventDefault();
                      saveCatalogOrganizationState(
                        reorderCatalogItemsByDrop(orgState, coreOrderedKeys, dragKey, itemKey)
                      );
                      setDragKey(null);
                      setDragOverKey(null);
                    }}
                    onDragEnd={() => {
                      setDragKey(null);
                      setDragOverKey(null);
                    }}
                    className={`min-w-0 rounded-lg border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow ${
                      dragOverKey === itemKey
                        ? 'border-sky-500 ring-2 ring-sky-400/60'
                        : isPinned
                          ? 'border-sky-300 ring-1 ring-sky-100'
                          : isDocked
                            ? 'border-emerald-300'
                            : 'border-slate-200'
                    } ${arrangeMode && canManage ? 'cursor-grab active:cursor-grabbing' : ''} ${
                      dragKey === itemKey ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="space-y-3">
                      {arrangeMode && canManage ? (
                        <CatalogArrangeControls
                          label={plugin.manifest.name}
                          position={idx}
                          total={filteredCorePlugins.length}
                          pinned={isPinned}
                          onMoveUp={() =>
                            saveCatalogOrganizationState(
                              moveCatalogItem(orgState, coreOrderedKeys, itemKey, 'up')
                            )
                          }
                          onMoveDown={() =>
                            saveCatalogOrganizationState(
                              moveCatalogItem(orgState, coreOrderedKeys, itemKey, 'down')
                            )
                          }
                          onPinTop={() =>
                            saveCatalogOrganizationState(
                              moveCatalogItem(orgState, coreOrderedKeys, itemKey, 'top')
                            )
                          }
                          onEdit={openEditor}
                        />
                      ) : null}
                      <FeaturedImageBanner
                        kernel={kernel}
                        input={coreSnapInput}
                        snapshotRecord={snapshots[buildSnapshotKey('core-plugin', id)]}
                        compact
                      />
                      <div className="space-y-2">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base font-semibold text-slate-900">{plugin.manifest.name}</h2>
                          {canManage ? (
                            <button
                              type="button"
                              onClick={openEditor}
                              title={`Edit tags & category for ${plugin.manifest.name}`}
                              aria-label={`Edit tags and category for ${plugin.manifest.name}`}
                              className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
                            >
                              <Tag className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {effCat} ·{' '}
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
                      <CatalogTagChips
                        tags={effTags}
                        activeTag={activeTag}
                        onSelectTag={handleSelectTag}
                        maxVisible={5}
                      />
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                      <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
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
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap disabled:opacity-40 cursor-pointer ${
                            isActive
                              ? 'border border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {isActive ? 'Deactivate' : 'Activate'}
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
                            aria-label={`Open ${plugin.manifest.name} inside ValdevraCMS Core Pro`}
                            title="Open this docked module inside ValdevraCMS Core Pro"
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Core Pro</span>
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
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                          >
                            <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Core Pro</span>
                          </button>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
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
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{checkingCoreId === id ? '...' : 'Check'}</span>
                        </button>

                        <button
                          type="button"
                          aria-label={`Settings for ${plugin.manifest.name}`}
                          title={`Configure ${plugin.manifest.name} settings`}
                          onClick={() => openPluginInspector(id, 'catalog-core')}
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <span className="font-mono text-[10px] text-slate-400">Core SDK Pro</span>
                      </div>
                    </div>
                  </div>
                );
              });
              })()}
            </div>
          )}
        </div>
      ) : null}

      {/* Tab: Master Plugins */}
      {effectiveShowMaster ? (
        <MasterPluginsCatalogTab
          search={search}
          categoryFilter={categoryFilter}
          activeTag={activeTag}
          sortMode={sortMode}
          statusFilter={statusFilter}
          suggestedTags={suggestedTags}
          onSelectTag={handleSelectTag}
          arrangeMode={arrangeMode}
          onEditItem={canManage ? setOrganizerTarget : undefined}
          kernel={kernel}
          snapshot={snapshot}
          canManage={canManage}
        />
      ) : null}

      {/* Tab: Packages (Inert Metadata Discovery & Account Repository) */}
      {effectiveShowFrameworkPackages ? (
        <FrameworkPackagesCatalogTab
          search={search}
          activeProjectId={activeProjectId}
        />
      ) : null}

      {/* Tabs: Website & Dashboard Widgets */}
      {effectiveShowWebsiteWidgets &&
      (widgetSurface !== 'all' || filteredWebsiteWidgets.length > 0 || filteredDashboardWidgets.length === 0) ? (
        <CatalogWidgetsTab
          surface="website"
          search={search}
          categoryFilter={categoryFilter}
          activeTag={activeTag}
          sortMode={sortMode}
          statusFilter={statusFilter}
          suggestedTags={suggestedTags}
          onSelectTag={handleSelectTag}
          arrangeMode={arrangeMode}
          onEditItem={canManage ? setOrganizerTarget : undefined}
          kernel={kernel}
          snapshot={snapshot}
          canManage={canManage}
        />
      ) : null}
      {effectiveShowDashboardWidgets &&
      (widgetSurface !== 'all' || filteredDashboardWidgets.length > 0) ? (
        <CatalogWidgetsTab
          surface="dashboard"
          search={search}
          categoryFilter={categoryFilter}
          activeTag={activeTag}
          sortMode={sortMode}
          statusFilter={statusFilter}
          suggestedTags={suggestedTags}
          onSelectTag={handleSelectTag}
          arrangeMode={arrangeMode}
          onEditItem={canManage ? setOrganizerTarget : undefined}
          kernel={kernel}
          snapshot={snapshot}
          canManage={canManage}
        />
      ) : null}

      {/* Infinite Scroll Sentinel & Batch Status */}
      {!isAllOverview && !isWidgetTab && !isMasterTab && !effectiveShowFrameworkPackages && totalCount > 0 ? (
        <div
          ref={sentinelRef}
          data-testid="catalog-infinite-sentinel"
          className="flex flex-col items-center justify-center gap-2 border-t border-slate-200 pt-5 pb-2 text-xs text-slate-500"
        >
          <p className="tabular-nums">
            Showing <strong className="text-slate-800">{Math.min(visibleCount, totalCount)}</strong> of{' '}
            <strong className="text-slate-800">{totalCount}</strong>{' '}
            {primarySection === 'core'
              ? 'core modules'
              : primarySection === 'themes'
                ? 'themes'
                : 'plugins'}{' '}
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
          projectId={activeProjectId ?? undefined}
          mode={dashApprovalModal.mode}
          onClose={() => setDashApprovalModal(null)}
        />
      ) : null}

      <CatalogItemOrganizerModal
        target={organizerTarget}
        state={orgState}
        onClose={() => setOrganizerTarget(null)}
        onSave={(key, payload) => {
          saveCatalogOrganizationState(
            updateCatalogItemOverride(orgState, key, {
              tags: payload.tags,
              category: payload.category,
              themeSurface: payload.themeSurface,
              pinned: payload.pinned,
            })
          );
          kernel.notify({ title: 'Catalog item updated', variant: 'success' });
        }}
        onReset={(key) => {
          saveCatalogOrganizationState(resetCatalogItemOverride(orgState, key));
          kernel.notify({ title: 'Reset item to catalog defaults', variant: 'default' });
        }}
      />

      <CatalogTaxonomyManagerModal
        open={taxonomyModalOpen}
        state={orgState}
        descriptors={allCatalogDescriptors}
        tagCounts={collectTagCounts(
          allCatalogDescriptors.map((d) => {
            const ov = orgState.overrides[d.key];
            return ov?.tags !== undefined ? ov.tags : d.defaultTags;
          })
        )}
        onClose={() => setTaxonomyModalOpen(false)}
        onNotify={(title, variant) => kernel.notify({ title, variant: variant ?? 'default' })}
        onTagRenamed={(oldTag, newTag) => {
          if (activeTag && activeTag.toLowerCase() === oldTag.toLowerCase()) {
            handleSelectTag(newTag);
          }
        }}
        onTagDeleted={(tag) => {
          if (activeTag && activeTag.toLowerCase() === tag.toLowerCase()) {
            handleSelectTag('');
          }
        }}
      />
    </div>
  );
}
