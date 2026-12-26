import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ValdevraLoadingPage } from '@/src/plugins/valdevra-loading-page/components/LoadingSpinner';
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  Files,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Navigation,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Store,
  Sun,
  X,
} from '@/src/valdevra/iconsReact';
import { API_VERSION, ValdevraErrorBoundary, ValdevraLink, ValdevraSlot } from '@cmsvaldevra/sdk';
import { DEFAULT_DASHBOARD_THEME_ID } from '@/src/catalog/dashboardThemesCatalog';
import { DASHBOARD_WIDGET_CATALOG, WEBSITE_WIDGET_CATALOG } from '@/src/catalog/widgetsCatalog';
import { FRAMEWORK_PACKAGES_CATALOG } from '@/src/catalog/frameworkPackagesCatalog';
import { MASTER_PLUGIN_CATALOG } from '@/src/catalog/masterPluginsCatalog';
import { AI_PLATFORM_PLUGIN_ID } from '@/src/plugins/valdevra-ai-agent-development-platform/manifest';
import { SOCIAL_MASTER_PLUGIN_ID } from '@/src/plugins/valdevra-social-master/manifest';
import { getAccessibleForeground, getContrastRatio } from '@/src/core/colorContrast';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { cmsRoutes, resolveProjectPluginRoute, resolveProjectPreviewHref } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { activateDashboardThemeWithDependencies } from '@/src/core/themeActivation';
import { Globe, Server } from '@/src/valdevra/iconsReact';
import { ProjectSwitcher } from './projects/ProjectSwitcher';
import { SnapshotRenderStage } from './snapshots/SnapshotRenderStage';
import { SnapshotStudioAutoRunner } from './snapshots/SnapshotStudioAutoRunner';
import { AI_WEB_BUILDER_PRO_THEME_ID } from '@/src/catalog/dashboard-themes/ai-web-builder-pro/manifest';
import {
  buildScopedThemeStyleVars,
  loadAiBuilderProPrefs,
  saveAiBuilderProPrefs,
  type AiWebBuilderProPreferences,
} from '@/src/catalog/dashboard-themes/ai-web-builder-pro/preferences';
import { Bot, Sparkles } from '@/src/valdevra/iconsReact';

type PrimaryMenuId =
  | 'dashboard'
  | 'projects'
  | 'domains'
  | 'content'
  | 'themes'
  | 'plugins'
  | 'catalog'
  | 'deploy'
  | 'docs'
  | 'system';

interface SubMenuItem {
  id: string;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

function extractProjectIdFromPath(pathname: string): string | null {
  if (!pathname.startsWith('/admin/projects/')) return null;
  const rest = pathname.slice('/admin/projects/'.length);
  const seg = rest.split('/')[0];
  if (!seg || seg === 'new') return null;
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

const STUDIO_PRIMARY_ITEMS: {
  id: PrimaryMenuId;
  label: string;
  defaultPath: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', defaultPath: cmsRoutes.admin(), icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', defaultPath: cmsRoutes.projects(), icon: Layers },
  { id: 'domains', label: 'Domains', defaultPath: cmsRoutes.domains(), icon: Globe },
  { id: 'catalog', label: 'Catalog', defaultPath: cmsRoutes.catalog('plugins'), icon: Store },
  { id: 'docs', label: 'Docs', defaultPath: cmsRoutes.docs(), icon: BookOpen },
  { id: 'system', label: 'System', defaultPath: cmsRoutes.settings(), icon: Settings },
];

function buildProjectPrimaryItems(projectId: string): {
  id: PrimaryMenuId;
  label: string;
  defaultPath: string;
  icon: React.ComponentType<{ className?: string }>;
}[] {
  return [
    { id: 'dashboard', label: 'Overview', defaultPath: cmsRoutes.project(projectId), icon: LayoutDashboard },
    { id: 'content', label: 'Content', defaultPath: cmsRoutes.projectContent(projectId), icon: Files },
    { id: 'themes', label: 'Themes', defaultPath: cmsRoutes.projectThemes(projectId), icon: Palette },
    { id: 'plugins', label: 'Plugins', defaultPath: cmsRoutes.projectPlugins(projectId), icon: Puzzle },
    { id: 'catalog', label: 'Catalog', defaultPath: cmsRoutes.projectCatalog(projectId, 'plugins'), icon: Store },
    { id: 'deploy', label: 'Deploy', defaultPath: cmsRoutes.projectSection(projectId, 'deployments'), icon: Server },
    { id: 'system', label: 'Settings', defaultPath: cmsRoutes.projectSection(projectId, 'settings'), icon: Settings },
  ];
}

function inferPrimaryMenu(pathname: string, extensionPaths: string[]): PrimaryMenuId {
  const projectId = extractProjectIdFromPath(pathname);
  if (projectId) {
    const rest = pathname.slice(`/admin/projects/${encodeURIComponent(projectId)}`.length);
    const tail = rest.startsWith('/') ? rest.slice(1) : rest;
    const altRest = pathname.slice(`/admin/projects/${projectId}`.length);
    const section = (tail || (altRest.startsWith('/') ? altRest.slice(1) : altRest)).split('/')[0] ?? '';
    if (!section) return 'dashboard';
    if (section === 'content' || section === 'media' || section === 'menus') return 'content';
    if (section === 'themes' || section === 'dashboard-themes' || section === 'dashboard-theme') return 'themes';
    if (section === 'plugins' || section === 'packages' || section === 'ext' || section === 'core' || section === 'api') return 'plugins';
    if (section === 'catalog') return 'catalog';
    if (['domains', 'dns', 'deployments', 'environments', 'apis', 'backups', 'monitoring'].includes(section)) {
      return 'deploy';
    }
    if (section === 'users' || section === 'settings') return 'system';
    return 'dashboard';
  }
  if (pathname === '/admin' || pathname === '/admin/') return 'dashboard';
  if (pathname === '/admin/projects' || pathname.startsWith('/admin/projects/')) return 'projects';
  if (pathname === '/admin/domains' || pathname.startsWith('/admin/domains/')) return 'domains';
  if (
    pathname.startsWith('/admin/content') ||
    pathname.startsWith('/admin/editor') ||
    pathname.startsWith('/admin/media')
  ) {
    return 'projects';
  }
  if (
    pathname.startsWith('/admin/catalog') ||
    pathname === '/admin/themes/catalog' ||
    pathname === '/admin/plugins/catalog' ||
    pathname === '/admin/core/catalog'
  ) {
    return 'catalog';
  }
  if (
    pathname.startsWith('/admin/themes') ||
    pathname.startsWith('/admin/dashboard-theme') ||
    pathname.startsWith('/admin/menus')
  ) {
    return 'system';
  }
  if (
    pathname.startsWith('/admin/plugins') ||
    pathname.startsWith('/admin/api') ||
    extensionPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return 'catalog';
  }
  if (pathname.startsWith('/admin/docs')) {
    return 'docs';
  }
  if (
    pathname.startsWith('/admin/core') ||
    pathname.startsWith('/admin/settings') ||
    pathname.startsWith('/admin/users') ||
    pathname.startsWith('/admin/compliance') ||
    pathname.startsWith('/admin/health') ||
    pathname.startsWith('/admin/extensions')
  ) {
    return 'system';
  }
  return 'dashboard';
}

interface AdminShellProps {
  pathname: string;
  breadcrumb: string;
  children: React.ReactNode;
}

export function AdminShell({ pathname, breadcrumb, children }: AdminShellProps) {
  const { kernel, snapshot, setCommandPaletteOpen, previewDashboardThemeId, setPreviewDashboardThemeId } = useValdevraStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHeaderMenu, setActiveHeaderMenu] = useState<'theme' | 'alerts' | null>(null);
  const [awbpPrefs, setAwbpPrefs] = useState<AiWebBuilderProPreferences>(() => loadAiBuilderProPrefs());
  const [navSearch, setNavSearch] = useState('');
  const headerMenusRef = useRef<HTMLDivElement | null>(null);
  const currentSearch = useValdevraSearch();

  useEffect(() => {
    const syncPrefs = () => setAwbpPrefs(loadAiBuilderProPrefs());
    window.addEventListener('awbp:prefs-updated', syncPrefs);
    return () => window.removeEventListener('awbp:prefs-updated', syncPrefs);
  }, []);

  const visibleMenuItems = useMemo(() => {
    if (!snapshot || !kernel) return [];
    return snapshot.adminMenuItems.filter(
      (item) => !item.permission || kernel.can(item.permission)
    );
  }, [snapshot, kernel]);

  const extensionPluginPaths = useMemo(
    () =>
      visibleMenuItems
        .filter((m) => m.group === 'Extensions' && m.id !== 'plugins')
        .map((m) => m.path),
    [visibleMenuItems]
  );

  const routeProjectId = useMemo(() => extractProjectIdFromPath(pathname), [pathname]);
  const PRIMARY_ITEMS = useMemo(
    () => (routeProjectId ? buildProjectPrimaryItems(routeProjectId) : STUDIO_PRIMARY_ITEMS),
    [routeProjectId]
  );

  const inferredPrimary = useMemo(
    () => inferPrimaryMenu(pathname, extensionPluginPaths),
    [pathname, extensionPluginPaths]
  );

  const [selectedPrimary, setSelectedPrimary] = useState<PrimaryMenuId>(inferredPrimary);
  const [expandedPrimary, setExpandedPrimary] = useState<PrimaryMenuId | null>(inferredPrimary);
  const [lastPathname, setLastPathname] = useState(pathname);

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setSelectedPrimary(inferredPrimary);
    setExpandedPrimary(inferredPrimary);
  }

  useEffect(() => {
    if (!mobileOpen && !activeHeaderMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setActiveHeaderMenu(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        activeHeaderMenu &&
        headerMenusRef.current &&
        !headerMenusRef.current.contains(e.target as Node)
      ) {
        setActiveHeaderMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileOpen, activeHeaderMenu]);

  if (!snapshot || !kernel) {
    return <ValdevraLoadingPage scope="boot" surface="admin" fullScreen />;
  }

  const currentUser = kernel.getCurrentUser();
  const canManageSettings = kernel.can('settings:write');
  const userThemeCount = kernel.getUserThemeIds().length;
  const userDashboardThemeCount = kernel.getUserDashboardThemeIds().length;
  const allDashboardThemes = kernel.getAllDashboardThemes();
  const submenuLayout = snapshot.siteSettings.submenuLayout === 'external' ? 'external' : 'accordion';

  // Real system alerts sourced strictly from kernel diagnostics, collisions, and quarantine state
  const alertDiagnostics = snapshot.diagnostics.filter(
    (d) => d.level === 'error' || d.level === 'warn'
  );
  const totalAlertCount =
    alertDiagnostics.length +
    snapshot.routeCollisions.length +
    snapshot.quarantinedPluginIds.length;

  // Resolve effective Dashboard Theme (Safe Mode ALWAYS forces Classic CMS fallback)
  const isPreviewingDashboard = Boolean(!snapshot.safeMode && previewDashboardThemeId);
  const routeProjectDashThemeId = routeProjectId
    ? snapshot.projectData?.[routeProjectId]?.activeDashboardThemeId
    : undefined;
  const effectiveDashThemeId = snapshot.safeMode
    ? DEFAULT_DASHBOARD_THEME_ID
    : (previewDashboardThemeId ??
      routeProjectDashThemeId ??
      (routeProjectId ? DEFAULT_DASHBOARD_THEME_ID : snapshot.activeDashboardThemeId) ??
      DEFAULT_DASHBOARD_THEME_ID);
  const effectiveDashTheme =
    kernel.getDashboardThemeById(effectiveDashThemeId) ?? kernel.getActiveDashboardTheme();
  const dashConfig = routeProjectId
    ? kernel.getProjectDashboardThemeConfig(routeProjectId, effectiveDashTheme.manifest.id)
    : kernel.getDashboardThemeConfig(effectiveDashTheme.manifest.id);

  const effectiveAppearance =
    snapshot.safeMode
      ? 'light'
      : dashConfig.appearanceOverride !== 'default'
        ? dashConfig.appearanceOverride
        : effectiveDashTheme.manifest.appearance;
  const effectiveDensity =
    dashConfig.densityOverride !== 'default'
      ? dashConfig.densityOverride
      : effectiveDashTheme.manifest.density;
  const effectiveNavStyle =
    snapshot.safeMode
      ? (submenuLayout === 'external' ? 'dual-rail' : 'sidebar-classic')
      : dashConfig.navStyleOverride !== 'default'
        ? dashConfig.navStyleOverride
        : effectiveDashTheme.manifest.navStyle;

  const radiusCard =
    dashConfig.cornerRadius === 'sharp'
      ? '0.25rem'
      : dashConfig.cornerRadius === 'soft'
        ? '0.75rem'
        : '0.5rem';
  const radiusControl =
    dashConfig.cornerRadius === 'sharp'
      ? '0.25rem'
      : dashConfig.cornerRadius === 'soft'
        ? '0.5rem'
        : '0.375rem';

  const isDarkDash = effectiveAppearance === 'dark';
  const c = effectiveDashTheme.tokens.colors;
  const rawAccent = dashConfig.accentColor || c.accent;
  const darkSurfaceContrast =
    isDarkDash && effectiveDashTheme.manifest.appearance === 'light'
      ? getContrastRatio(rawAccent, '#111827')
      : null;
  const effectiveAccent =
    darkSurfaceContrast !== null && darkSurfaceContrast < 2.0 ? '#f1f5f9' : rawAccent;
  const accessibleAccentText = getAccessibleForeground(effectiveAccent, c.accentText);

  // Sync sidebar palette cleanly when appearance overrides invert theme native mode
  const useNativeNav =
    (isDarkDash && effectiveDashTheme.manifest.appearance === 'dark') ||
    (!isDarkDash && effectiveDashTheme.manifest.appearance === 'light');
  const navBg = useNativeNav ? c.navBg : isDarkDash ? '#080c13' : '#0f172a';
  const navText = useNativeNav ? c.navText : '#f1f5f9';
  const navMuted = useNativeNav ? c.navMuted : '#94a3b8';
  const navActiveBg = useNativeNav ? c.navActiveBg : isDarkDash ? effectiveAccent : '#ffffff';
  const navActiveText = useNativeNav
    ? c.navActiveText
    : isDarkDash
      ? accessibleAccentText
      : '#0f172a';
  const navBorder = useNativeNav ? c.navBorder : '#1e293b';
  const headerBg = useNativeNav ? c.headerBg : isDarkDash ? '#111827' : '#ffffff';

  const adminCssVars = {
    fontFamily: effectiveDashTheme.tokens.typography.bodyFont,
    '--dash-bg': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#0b0f17' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#f8fafc' : c.background),
    '--dash-surface': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#111827' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#ffffff' : c.surface),
    '--dash-surface-bg': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#111827' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#ffffff' : c.surface),
    '--dash-surface-muted': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#161f30' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#f1f5f9' : c.surfaceMuted),
    '--dash-card-bg': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#161f30' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#f1f5f9' : c.surfaceMuted),
    '--dash-surface-hover': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#1f293d' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#e2e8f0' : c.surfaceHover),
    '--dash-text': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#f1f5f9' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#0f172a' : c.text),
    '--dash-text-muted': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#94a3b8' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#475569' : c.textMuted),
    '--dash-border': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#253147' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#e2e8f0' : c.border),
    '--dash-border-strong': isDarkDash && effectiveDashTheme.manifest.appearance === 'light' ? '#334155' : (!isDarkDash && effectiveDashTheme.manifest.appearance === 'dark' ? '#cbd5e1' : c.borderStrong),
    '--dash-accent': effectiveAccent,
    '--dash-accent-text': accessibleAccentText,
    '--dash-radius-card': radiusCard,
    '--dash-radius-control': radiusControl,
    '--dash-font-body': effectiveDashTheme.tokens.typography.bodyFont,
    '--dash-font-display': effectiveDashTheme.tokens.typography.displayFont,
    '--dash-font-mono': effectiveDashTheme.tokens.typography.monoFont,
    ...(effectiveDashTheme.manifest.id === AI_WEB_BUILDER_PRO_THEME_ID
      ? buildScopedThemeStyleVars(awbpPrefs, isDarkDash)
      : {}),
  } as React.CSSProperties;
  const isAwbpActive = effectiveDashTheme.manifest.id === AI_WEB_BUILDER_PRO_THEME_ID;
  const toggleAwbpSidebarCollapse = () => {
    const next = { ...awbpPrefs, sidebarCollapsed: !awbpPrefs.sidebarCollapsed };
    setAwbpPrefs(next);
    saveAiBuilderProPrefs(next);
  };

  const navigateTo = (targetPath: string) => {
    setMobileOpen(false);
    setActiveHeaderMenu(null);
    navigateWithValdevra(targetPath);
  };

  const toggleSubmenuLayout = () => {
    const next = submenuLayout === 'accordion' ? 'external' : 'accordion';
    void kernel.updateSiteSettings({ submenuLayout: next });
  };

  const toggleAppearanceMode = async () => {
    if (!canManageSettings || snapshot.safeMode) return;
    const nextAppearance = effectiveAppearance === 'dark' ? 'light' : 'dark';
    try {
      await kernel.updateDashboardThemeConfig(effectiveDashTheme.manifest.id, {
        appearanceOverride: nextAppearance,
      });
    } catch (err) {
      kernel.notify({
        title: 'Unable to update color mode',
        description: err instanceof Error ? err.message : String(err),
        variant: 'error',
      });
    }
  };

  const getSubmenuForPrimary = (primary: PrimaryMenuId): { title: string; items: SubMenuItem[] } => {
    const activeProject = routeProjectId
      ? (snapshot.projects ?? []).find((p) => p.id === routeProjectId)
      : undefined;
    const rootProject =
      (snapshot.projects ?? []).find((p) => p.id === snapshot.rootProjectId) ??
      (snapshot.projects ?? []).find((p) => p.isRootProject);

    // Project Context submenus (all website content/media/menus/themes/plugins live inside project)
    if (routeProjectId) {
      const bucket = snapshot.projectData?.[routeProjectId];
      if (primary === 'dashboard') {
        return {
          title: activeProject?.name ?? 'Project',
          items: [
            { id: 'proj-overview', label: 'Project Overview', path: cmsRoutes.project(routeProjectId), icon: LayoutDashboard },
            { id: 'proj-content', label: 'Content Studio', path: cmsRoutes.projectContent(routeProjectId), icon: Files, badge: String(bucket?.entries.length ?? 0) },
          ],
        };
      }
      if (primary === 'content') {
        return {
          title: 'Content',
          items: [
            { id: 'proj-content-all', label: 'All Content', path: cmsRoutes.projectContent(routeProjectId), icon: Files, badge: String(bucket?.entries.length ?? 0) },
            { id: 'proj-content-types', label: 'Content Types', path: cmsRoutes.projectContentNewType(routeProjectId), icon: Layers },
            { id: 'proj-media', label: 'Media Library', path: cmsRoutes.projectMedia(routeProjectId), icon: ImageIcon, badge: String(bucket?.media.length ?? 0) },
            { id: 'proj-menus', label: 'Navigation Menus', path: cmsRoutes.projectMenus(routeProjectId), icon: Navigation, badge: String(bucket?.menus.length ?? 0) },
          ],
        };
      }
      if (primary === 'themes') {
        return {
          title: 'Themes',
          items: [
            {
              id: 'proj-themes-list',
              label: 'Project Themes',
              path: cmsRoutes.projectThemes(routeProjectId),
              icon: Palette,
              badge: String(
                kernel.getProjectIsolationReport(routeProjectId)?.installedThemes.length ?? userThemeCount
              ),
            },
            { id: 'proj-themes-catalog', label: 'Theme Catalog', path: cmsRoutes.projectCatalog(routeProjectId, 'themes'), icon: Store },
          ],
        };
      }
      if (primary === 'plugins') {
        const enabledPluginSet = new Set(bucket?.enabledPlugins ?? []);
        const projectPluginSections: SubMenuItem[] = visibleMenuItems
          .filter(
            (item) =>
              item.group === 'Extensions' &&
              item.registeredBy &&
              item.registeredBy !== 'kernel' &&
              enabledPluginSet.has(item.registeredBy) &&
              item.path !== '/admin/plugins'
          )
          .map((item) => {
            let scopedPath: string;
            if (item.path === '/admin/api' || item.path.startsWith('/admin/api/')) {
              const rawTab = item.path.slice('/admin/api'.length).replace(/^\//, '');
              scopedPath = cmsRoutes.projectApi(
                routeProjectId,
                (rawTab || 'builder') as Parameters<typeof cmsRoutes.projectApi>[1]
              );
            } else if (item.path === '/admin/core' || item.path.startsWith('/admin/core/')) {
              const rawSec = item.path.slice('/admin/core'.length).replace(/^\//, '');
              scopedPath = cmsRoutes.projectCore(routeProjectId, rawSec || undefined);
            } else {
              scopedPath = resolveProjectPluginRoute(
                snapshot.adminRoutes,
                routeProjectId,
                item.registeredBy!,
                item.path
              );
            }
            return {
              id: `proj-ext-${item.registeredBy}-${item.id}`,
              label: item.label,
              path: scopedPath,
              icon: item.path.startsWith('/admin/api') ? Code2 : Puzzle,
            };
          });
        return {
          title: 'Plugins',
          items: [
            { id: 'proj-plugins-list', label: 'Project Plugins', path: cmsRoutes.projectPlugins(routeProjectId), icon: Puzzle, badge: String(bucket?.enabledPlugins.length ?? 0) },
            { id: 'proj-packages', label: 'Packages', path: cmsRoutes.projectPackages(routeProjectId), icon: Package },
            { id: 'proj-plugins-catalog', label: 'Plugin Catalog', path: cmsRoutes.projectCatalog(routeProjectId, 'plugins'), icon: Store },
            ...projectPluginSections,
          ],
        };
      }
      if (primary === 'catalog') {
        return {
          title: 'Catalog',
          items: [
            { id: 'proj-cat-plugins', label: 'Plugin Catalog', path: cmsRoutes.projectCatalog(routeProjectId, 'plugins'), icon: Puzzle },
            { id: 'proj-cat-themes', label: 'Theme Catalog', path: cmsRoutes.projectCatalog(routeProjectId, 'themes'), icon: Palette },
            { id: 'proj-cat-master', label: 'Master Plugins', path: cmsRoutes.projectCatalog(routeProjectId, 'master-plugins'), icon: Boxes },
            { id: 'proj-cat-framework-packages', label: 'Packages', path: cmsRoutes.projectCatalog(routeProjectId, 'framework-packages'), icon: Package },
          ],
        };
      }
      if (primary === 'deploy') {
        return {
          title: 'Deploy & Infra',
          items: [
            { id: 'proj-domains', label: 'Domains', path: cmsRoutes.projectSection(routeProjectId, 'domains'), icon: Globe },
            { id: 'proj-dns', label: 'DNS Records', path: cmsRoutes.projectSection(routeProjectId, 'dns'), icon: Globe },
            { id: 'proj-deployments', label: 'Deployments', path: cmsRoutes.projectSection(routeProjectId, 'deployments'), icon: Server },
            { id: 'proj-environments', label: 'Environments', path: cmsRoutes.projectSection(routeProjectId, 'environments'), icon: Activity },
            { id: 'proj-apis', label: 'API Keys', path: cmsRoutes.projectSection(routeProjectId, 'apis'), icon: Code2 },
            { id: 'proj-databases', label: 'Multi-Database', path: cmsRoutes.projectDatabases(routeProjectId), icon: Database },
            { id: 'proj-backups', label: 'Backups', path: cmsRoutes.projectSection(routeProjectId, 'backups'), icon: FolderOpen },
            { id: 'proj-monitoring', label: 'Monitoring', path: cmsRoutes.projectSection(routeProjectId, 'monitoring'), icon: Activity },
          ],
        };
      }
      return {
        title: 'Project Settings',
        items: [
          { id: 'proj-users', label: 'Project Members', path: cmsRoutes.projectSection(routeProjectId, 'users'), icon: ShieldCheck },
          { id: 'proj-settings', label: 'General & Root', path: cmsRoutes.projectSection(routeProjectId, 'settings'), icon: Settings },
        ],
      };
    }

    // Platform Studio Context submenus (no root-level website content editing)
    if (primary === 'dashboard') {
      return {
        title: 'Studio',
        items: [
          { id: 'dash-overview', label: 'Studio Overview', path: cmsRoutes.admin(), icon: LayoutDashboard },
          ...(isAwbpActive
            ? [
                { id: 'dash-workspace', label: 'Developer Workspace', path: cmsRoutes.workspace(), icon: Code2 },
                { id: 'dash-ai-builder', label: 'AI Builder', path: cmsRoutes.aiBuilder(), icon: Sparkles },
                { id: 'dash-agent-studio', label: 'Agent & Workflows', path: cmsRoutes.agentStudio(), icon: Bot },
              ]
            : []),
          { id: 'dash-projects', label: 'All Projects', path: cmsRoutes.projects(), icon: Layers, badge: String((snapshot.projects ?? []).length) },
          { id: 'dash-new-project', label: 'Create Project', path: cmsRoutes.projectNew(), icon: FolderOpen },
          ...(rootProject
            ? [{ id: 'dash-root-project', label: rootProject.name, path: cmsRoutes.project(rootProject.id), icon: Globe, badge: 'ROOT' }]
            : []),
        ],
      };
    }

    if (primary === 'projects') {
      return {
        title: 'Projects',
        items: [
          { id: 'projects-all', label: 'All Projects', path: cmsRoutes.projects(), icon: Layers, badge: String((snapshot.projects ?? []).length) },
          { id: 'projects-new', label: 'Create Project', path: cmsRoutes.projectNew(), icon: FolderOpen },
          ...(rootProject
            ? [
                { id: 'projects-root', label: `Root: ${rootProject.name}`, path: cmsRoutes.project(rootProject.id), icon: Globe, badge: 'ROOT' },
                { id: 'projects-root-content', label: 'Root Content Studio', path: cmsRoutes.projectContent(rootProject.id), icon: Files },
              ]
            : []),
        ],
      };
    }

    if (primary === 'domains') {
      return {
        title: 'Domains & Routing',
        items: [
          { id: 'domains-overview', label: 'Root & Domain Map', path: cmsRoutes.domains(), icon: Globe },
          ...(rootProject
            ? [{ id: 'domains-root-manage', label: 'Manage Root DNS', path: cmsRoutes.projectSection(rootProject.id, 'dns'), icon: Server }]
            : []),
          { id: 'domains-projects', label: 'All Projects', path: cmsRoutes.projects(), icon: Layers },
        ],
      };
    }

    if (primary === 'catalog') {
      const pluginsCount = snapshot.pluginCatalogIds.filter(
        (id) => id !== AI_PLATFORM_PLUGIN_ID && id !== SOCIAL_MASTER_PLUGIN_ID
      ).length;
      const totalThemesCount =
        snapshot.themeCatalogIds.length + snapshot.dashboardThemeCatalogIds.length;
      const totalWidgetsCount =
        WEBSITE_WIDGET_CATALOG.length + DASHBOARD_WIDGET_CATALOG.length;
      const totalCatalogCount =
        pluginsCount +
        MASTER_PLUGIN_CATALOG.length +
        FRAMEWORK_PACKAGES_CATALOG.length +
        totalThemesCount +
        totalWidgetsCount +
        snapshot.corePluginCatalogIds.length;
      return {
        title: 'Catalog',
        items: [
          {
            id: 'catalog-all',
            label: 'All',
            path: cmsRoutes.catalog('all'),
            icon: Store,
            badge: String(totalCatalogCount),
          },
          {
            id: 'catalog-plugins',
            label: 'Plugins',
            path: cmsRoutes.catalog('plugins'),
            icon: Puzzle,
            badge: String(pluginsCount),
          },
          {
            id: 'catalog-themes',
            label: 'Themes',
            path: cmsRoutes.catalog('themes'),
            icon: Palette,
            badge: String(totalThemesCount),
          },
          {
            id: 'catalog-master-plugins',
            label: 'Master',
            path: cmsRoutes.catalog('master-plugins'),
            icon: Boxes,
            badge: String(MASTER_PLUGIN_CATALOG.length),
          },
          {
            id: 'catalog-framework-packages',
            label: 'Packages',
            path: cmsRoutes.catalog('framework-packages'),
            icon: Package,
            badge: String(FRAMEWORK_PACKAGES_CATALOG.length),
          },
          {
            id: 'catalog-widgets',
            label: 'Widgets',
            path: cmsRoutes.catalog('widgets'),
            icon: Layers,
            badge: String(totalWidgetsCount),
          },
          {
            id: 'catalog-core',
            label: 'Core',
            path: cmsRoutes.catalog('core'),
            icon: Cpu,
            badge: String(snapshot.corePluginCatalogIds.length),
          },
        ],
      };
    }

    if (primary === 'docs') {
      return {
        title: 'Docs',
        items: [
          { id: 'docs-notice', label: 'Mandatory Rules & Docs', path: cmsRoutes.docs(), icon: BookOpen },
          { id: 'docs-dev-api', label: 'Developer API & SDK', path: cmsRoutes.api('builder'), icon: Code2 },
          { id: 'docs-theme-api', label: 'Theme API & Tokens', path: cmsRoutes.api('theme-api'), icon: Palette },
          { id: 'docs-compliance', label: 'SDK Compliance', path: cmsRoutes.compliance(), icon: ShieldCheck },
        ],
      };
    }

    return {
      title: 'System',
      items: [
        { id: 'sys-core-pro', label: 'Core Pro', path: cmsRoutes.core(), icon: Cpu, badge: 'PRO' },
        { id: 'sys-dash-themes', label: 'Dashboard Themes', path: cmsRoutes.dashboardThemes(), icon: LayoutDashboard, badge: String(userDashboardThemeCount) },
        { id: 'sys-settings', label: 'Platform Settings', path: cmsRoutes.settings(), icon: Settings },
        { id: 'sys-users', label: 'Users & RBAC', path: cmsRoutes.users(), icon: ShieldCheck },
        { id: 'sys-compliance', label: 'SDK Compliance', path: cmsRoutes.compliance(), icon: BookOpen },
        { id: 'sys-health', label: 'System Health', path: cmsRoutes.health(), icon: Activity },
      ],
    };
  };

  const activeSubmenu = getSubmenuForPrimary(selectedPrimary);
  const fullLocation = `${pathname}${currentSearch}`;

  const isSubItemActive = (itemPath: string): boolean => {
    if (itemPath === '/admin/catalog/all') {
      return pathname === '/admin/catalog/all' || pathname === '/admin/catalog';
    }
    if (itemPath === '/admin/catalog/plugins') {
      return (
        pathname === '/admin/catalog/plugins' ||
        pathname.startsWith('/admin/catalog/plugins/') ||
        pathname === '/admin/catalog/dashboard-plugins'
      );
    }
    if (itemPath === '/admin/catalog/master-plugins') {
      return pathname === '/admin/catalog/master-plugins';
    }
    if (itemPath === '/admin/catalog/framework-packages') {
      return pathname === '/admin/catalog/framework-packages';
    }
    if (itemPath === '/admin/catalog/themes') {
      return (
        pathname === '/admin/catalog/themes' ||
        pathname.startsWith('/admin/catalog/themes/') ||
        pathname === '/admin/catalog/dashboard-themes' ||
        pathname.startsWith('/admin/catalog/dashboard-themes/')
      );
    }
    if (itemPath === '/admin/catalog/widgets') {
      return (
        pathname === '/admin/catalog/widgets' ||
        pathname === '/admin/catalog/website-widgets' ||
        pathname === '/admin/catalog/dashboard-widgets'
      );
    }
    if (itemPath === '/admin/catalog/core') {
      return pathname === '/admin/catalog/core' || pathname.startsWith('/admin/catalog/core/');
    }
    if (itemPath.includes('?')) {
      return fullLocation === itemPath;
    }
    if (itemPath === '/admin') {
      return pathname === '/admin' || pathname === '/admin/';
    }
    if (itemPath === '/admin/content') {
      return (
        (pathname === '/admin/content' && !currentSearch.includes('type=')) ||
        pathname.startsWith('/admin/content/')
      );
    }
    if (itemPath === '/admin/themes') {
      return (
        pathname === '/admin/themes' ||
        (pathname.startsWith('/admin/themes/') && !pathname.startsWith('/admin/themes/dashboard'))
      );
    }
    if (itemPath === '/admin/themes/dashboard') {
      return (
        pathname.startsWith('/admin/themes/dashboard') ||
        pathname.startsWith('/admin/dashboard-theme')
      );
    }
    if (itemPath === '/admin/plugins') {
      return pathname === '/admin/plugins' || pathname.startsWith('/admin/plugins/');
    }
    if (itemPath === '/admin/api/builder') {
      return pathname === '/admin/api' || (pathname.startsWith('/admin/api/') && pathname !== '/admin/api/theme-api');
    }
    if (itemPath === '/admin/api/theme-api') {
      return pathname === '/admin/api/theme-api';
    }
    if (itemPath === cmsRoutes.projects()) {
      return pathname === itemPath || pathname === `${itemPath}/`;
    }
    if (routeProjectId && itemPath === cmsRoutes.project(routeProjectId)) {
      return pathname === itemPath;
    }
    return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
  };

  const renderLayoutToggleButton = () => (
    <button
      type="button"
      onClick={toggleSubmenuLayout}
      aria-label={
        submenuLayout === 'accordion'
          ? 'Open submenu externally on right'
          : 'Dock submenu inside menu'
      }
      title={
        submenuLayout === 'accordion'
          ? 'Open submenu externally on right'
          : 'Dock submenu inside menu'
      }
      data-testid="submenu-layout-toggle"
      className="rounded p-1.5 opacity-75 hover:opacity-100 transition-opacity shrink-0"
      style={{ color: navText }}
    >
      {submenuLayout === 'accordion' ? (
        <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
      ) : (
        <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );

  const renderAccordionNavigation = (isMobile: boolean) => (
    <div
      data-testid="admin-nav-accordion"
      className={`shrink-0 flex flex-col justify-between h-full border-r ${
        isAwbpActive && !isMobile ? 'w-[var(--awbp-sidebar-w,256px)] transition-[width] duration-150' : 'w-[min(18rem,calc(100vw-2.5rem))] lg:w-60 xl:w-64'
      }`}
      style={{ backgroundColor: navBg, color: navText, borderColor: navBorder }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-4"
          style={{ borderColor: navBorder }}
        >
          <button
            type="button"
            onClick={() => {
              setSelectedPrimary('dashboard');
              setExpandedPrimary('dashboard');
              navigateTo('/admin');
            }}
            className="text-left font-bold tracking-tight text-sm whitespace-nowrap"
            style={{ color: navText }}
          >
            ValdevraCMS Pro
          </button>
          <div className="flex items-center gap-1">
            {isAwbpActive && !isMobile ? (
              <button
                type="button"
                aria-label="Collapse sidebar to icon rail"
                title="Collapse sidebar"
                onClick={toggleAwbpSidebarCollapse}
                className="rounded p-1.5 opacity-75 hover:opacity-100 transition-opacity shrink-0"
                style={{ color: navText }}
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              renderLayoutToggleButton()
            )}
            {isMobile ? (
              <button
                type="button"
                aria-label="Close navigation drawer"
                onClick={() => setMobileOpen(false)}
                className="rounded p-1 opacity-80 hover:opacity-100"
                style={{ color: navText }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {isAwbpActive ? (
          <div className="px-2.5 pt-2.5">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: navMuted }}
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter navigation"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search studio..."
                className="h-8 w-full rounded-md border pl-8 pr-2 text-xs placeholder:text-slate-400 focus:outline-none"
                style={{
                  backgroundColor: `color-mix(in srgb, ${navText} 8%, ${navBg})`,
                  borderColor: navBorder,
                  color: navText,
                }}
              />
            </label>
          </div>
        ) : null}

        {routeProjectId ? (
          <div className="border-b px-2.5 py-2" style={{ borderColor: navBorder }}>
            <button
              type="button"
              onClick={() => {
                setSelectedPrimary('projects');
                setExpandedPrimary('projects');
                navigateTo(cmsRoutes.projects());
              }}
              className="flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
              style={{ borderColor: navBorder, color: navText }}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Back to Valdevra Studio</span>
            </button>
          </div>
        ) : null}

        <nav aria-label="Primary sections" className="p-2.5 space-y-1">
          {PRIMARY_ITEMS.filter((item) => {
            if (!isAwbpActive || !navSearch.trim()) return true;
            const q = navSearch.trim().toLowerCase();
            if (item.label.toLowerCase().includes(q)) return true;
            return getSubmenuForPrimary(item.id).items.some((s) => s.label.toLowerCase().includes(q));
          }).map((item) => {
            const Icon = item.icon;
            const isSelected = selectedPrimary === item.id;
            const isExpanded = expandedPrimary === item.id;
            const subMenu = getSubmenuForPrimary(item.id);

            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  aria-expanded={isExpanded}
                  onClick={() => {
                    if (isSelected && isExpanded) {
                      setExpandedPrimary(null);
                    } else {
                      setSelectedPrimary(item.id);
                      setExpandedPrimary(item.id);
                      navigateTo(item.defaultPath);
                    }
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-xs font-semibold transition-opacity whitespace-nowrap hover:opacity-100"
                  style={
                    isSelected
                      ? {
                          backgroundColor: navActiveBg,
                          color: navActiveText,
                        }
                      : {
                          color: navText,
                          opacity: 0.85,
                        }
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                  )}
                </button>

                {isExpanded ? (
                  <nav
                    aria-label={`${subMenu.title} submenu`}
                    className="ml-3 pl-2.5 border-l space-y-0.5 py-0.5"
                    style={{ borderColor: navBorder }}
                  >
                    {subMenu.items.map((sub) => {
                      const SubIcon = sub.icon;
                      const active = isSubItemActive(sub.path);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setSelectedPrimary(item.id);
                            navigateTo(sub.path);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-opacity whitespace-nowrap ${
                            active ? 'font-semibold' : 'font-medium opacity-80 hover:opacity-100'
                          }`}
                          style={
                            active
                              ? {
                                  backgroundColor: effectiveAccent,
                                  color: accessibleAccentText,
                                }
                              : { color: navText }
                          }
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <SubIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{sub.label}</span>
                          </span>
                          {sub.badge !== undefined ? (
                            <span className="font-mono text-[10px] tabular-nums shrink-0 opacity-75">
                              {sub.badge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </nav>
                ) : null}
              </div>
            );
          })}
        </nav>
      </div>

      <div
        className="border-t p-3 pb-16 lg:pb-4 space-y-3"
        style={{ backgroundColor: navBg, borderColor: navBorder }}
      >
        <div className="text-slate-900">
          <ValdevraSlot
            name="admin.sidebar.footer"
            context={{ surface: 'admin', pathname }}
            className="space-y-2"
          />
        </div>
        <label className="block text-[11px] font-medium" style={{ color: navMuted }}>
          Active Session Role
          <select
            aria-label="Switch active user session"
            value={snapshot.activeUserId}
            onChange={(e) => void kernel.switchActiveUser(e.target.value)}
            className="mt-1 w-full rounded-md border px-2 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--dash-surface)',
              color: 'var(--dash-text)',
              borderColor: 'var(--dash-border-strong)',
            }}
          >
            {snapshot.users.map((u) => {
              const role = snapshot.roles.find((r) => r.id === u.roleId);
              return (
                <option key={u.id} value={u.id}>
                  {u.name} ({role?.name ?? u.roleId})
                </option>
              );
            })}
          </select>
        </label>
        <div className="flex items-center justify-between pt-1 text-[10px]" style={{ color: navMuted }}>
          <span className="font-mono">SDK v{API_VERSION}</span>
          <span className="truncate max-w-[130px]" style={{ color: navText }}>
            {currentUser?.name ?? 'User'}
          </span>
        </div>
      </div>
    </div>
  );

  const renderDualNavigation = (isMobile: boolean) => (
    <div data-testid="admin-nav-external" className="flex h-full">
      {/* Tier 1: Left Big Menu Rail */}
      <div
        className="w-44 xl:w-48 shrink-0 flex flex-col justify-between"
        style={{ backgroundColor: navBg, color: navText }}
      >
        <div>
          <div
            className="flex items-center justify-between gap-2 border-b px-3.5 py-4"
            style={{ borderColor: navBorder }}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedPrimary('dashboard');
                setExpandedPrimary('dashboard');
                navigateTo('/admin');
              }}
              className="text-left font-bold tracking-tight text-sm whitespace-nowrap"
              style={{ color: navText }}
            >
              ValdevraCMS Pro
            </button>
            <div className="flex items-center gap-1">
              {renderLayoutToggleButton()}
              {isMobile ? (
                <button
                  type="button"
                  aria-label="Close navigation drawer"
                  onClick={() => setMobileOpen(false)}
                  className="rounded p-1 opacity-80 hover:opacity-100"
                  style={{ color: navText }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          {routeProjectId ? (
            <div className="border-b px-2.5 py-2" style={{ borderColor: navBorder }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedPrimary('projects');
                  setExpandedPrimary('projects');
                  navigateTo(cmsRoutes.projects());
                }}
                className="flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
                style={{ borderColor: navBorder, color: navText }}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Back to Valdevra Studio</span>
              </button>
            </div>
          ) : null}

          <nav aria-label="Primary sections" className="p-2.5 space-y-1">
            {PRIMARY_ITEMS.map((item) => {
              const Icon = item.icon;
              const isSelected = selectedPrimary === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => {
                    setSelectedPrimary(item.id);
                    setExpandedPrimary(item.id);
                    navigateTo(item.defaultPath);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-xs font-semibold transition-opacity whitespace-nowrap hover:opacity-100"
                  style={
                    isSelected
                      ? { backgroundColor: navActiveBg, color: navActiveText }
                      : { color: navText, opacity: 0.85 }
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t p-3 pb-16 lg:pb-4 space-y-2" style={{ borderColor: navBorder }}>
          <p className="font-mono text-[10px]" style={{ color: navMuted }}>
            SDK v{API_VERSION}
          </p>
          <p className="text-[11px] truncate" style={{ color: navText }}>
            {currentUser?.name ?? 'User'}
          </p>
        </div>
      </div>

      {/* Tier 2: External Right Submenu Panel */}
      <div
        className="w-48 xl:w-52 shrink-0 border-r flex flex-col justify-between"
        style={{
          backgroundColor: 'var(--dash-surface)',
          borderColor: 'var(--dash-border)',
          color: 'var(--dash-text)',
        }}
      >
        <div>
          <div className="border-b px-4 py-4" style={{ borderColor: 'var(--dash-border)' }}>
            <p className="text-[11px] font-medium" style={{ color: 'var(--dash-text-muted)' }}>
              Section
            </p>
            <h2 className="text-sm font-bold mt-0.5">{activeSubmenu.title}</h2>
          </div>

          <nav aria-label={`${activeSubmenu.title} submenu`} className="p-2.5 space-y-1">
            {activeSubmenu.items.map((sub) => {
              const SubIcon = sub.icon;
              const active = isSubItemActive(sub.path);
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => navigateTo(sub.path)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-xs transition-opacity whitespace-nowrap ${
                    active ? 'font-semibold' : 'font-medium hover:bg-slate-100'
                  }`}
                  style={
                    active
                      ? { backgroundColor: effectiveAccent, color: accessibleAccentText }
                      : { color: 'var(--dash-text)' }
                  }
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <SubIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{sub.label}</span>
                  </span>
                  {sub.badge !== undefined ? (
                    <span className="font-mono text-[10px] tabular-nums shrink-0 opacity-75">
                      {sub.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t p-3 pb-8 space-y-3" style={{ borderColor: 'var(--dash-border)' }}>
          <ValdevraSlot
            name="admin.sidebar.footer"
            context={{ surface: 'admin', pathname }}
            className="space-y-2"
          />
          <label className="block text-[11px] font-medium" style={{ color: 'var(--dash-text-muted)' }}>
            Active Session Role
            <select
              aria-label="Switch active user session"
              value={snapshot.activeUserId}
              onChange={(e) => void kernel.switchActiveUser(e.target.value)}
              className="mt-1 w-full rounded-md border px-2 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--dash-surface-muted)',
                borderColor: 'var(--dash-border-strong)',
                color: 'var(--dash-text)',
              }}
            >
              {snapshot.users.map((u) => {
                const role = snapshot.roles.find((r) => r.id === u.roleId);
                return (
                  <option key={u.id} value={u.id}>
                    {u.name} ({role?.name ?? u.roleId})
                  </option>
                );
              })}
            </select>
          </label>
        </div>
      </div>
    </div>
  );

  const renderCompactIconRail = () => (
    <div
      data-testid="admin-nav-compact"
      className="w-[68px] shrink-0 flex flex-col justify-between h-full border-r"
      style={{
        backgroundColor: navBg,
        color: navText,
        borderColor: navBorder,
      }}
    >
      <div className="flex flex-col items-center gap-1 py-3">
        <button
          type="button"
          title="ValdevraCMS Pro Home"
          aria-label="ValdevraCMS Pro Home"
          onClick={() => navigateTo('/admin')}
          className="mb-2 flex h-9 w-9 items-center justify-center rounded-md font-mono text-xs font-bold"
          style={{
            backgroundColor: effectiveAccent,
            color: accessibleAccentText,
          }}
        >
          V
        </button>
        <nav aria-label="Compact primary navigation" className="flex flex-col items-center gap-1.5">
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = selectedPrimary === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'true' : undefined}
                onClick={() => {
                  setSelectedPrimary(item.id);
                  navigateTo(item.defaultPath);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-md transition-opacity hover:opacity-100"
                style={
                  active
                    ? { backgroundColor: navActiveBg, color: navActiveText }
                    : { color: navMuted }
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            );
          })}
          <button
            type="button"
            title="Configure Dashboard"
            aria-label="Configure Dashboard"
            onClick={() =>
              navigateTo(
                routeProjectId
                  ? cmsRoutes.projectDashboardTheme(routeProjectId)
                  : cmsRoutes.dashboardTheme()
              )
            }
            className="mt-2 flex h-10 w-10 items-center justify-center rounded-md transition-colors border"
            style={{ borderColor: navBorder, color: navText }}
          >
            <Sliders className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      </div>
      <div
        className="flex flex-col items-center gap-2 pb-4 border-t pt-3"
        style={{ borderColor: navBorder }}
      >
        {isAwbpActive ? (
          <button
            type="button"
            title="Expand sidebar"
            aria-label="Expand sidebar"
            onClick={toggleAwbpSidebarCollapse}
            className="flex h-9 w-9 items-center justify-center rounded-md border opacity-85 hover:opacity-100"
            style={{ borderColor: navBorder, color: navText }}
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <span className="font-mono text-[9px] opacity-60">v{API_VERSION}</span>
      </div>
    </div>
  );

  const renderNavigation = (isMobile: boolean) => {
    if (isMobile) return renderAccordionNavigation(true);
    if (isAwbpActive && awbpPrefs.sidebarCollapsed && effectiveNavStyle === 'sidebar-classic') {
      return renderCompactIconRail();
    }
    if (effectiveNavStyle === 'dual-rail') return renderDualNavigation(false);
    if (effectiveNavStyle === 'sidebar-compact' || effectiveNavStyle === 'command-console') {
      return renderCompactIconRail();
    }
    return renderAccordionNavigation(false);
  };

  const isTopNavDesktop = effectiveNavStyle === 'top-nav';

  return (
    <div
      data-valdevra-surface="admin"
      data-dashboard-theme={effectiveDashTheme.manifest.id}
      data-dashboard-mode={effectiveAppearance}
      data-dashboard-density={effectiveDensity}
      data-dashboard-nav={effectiveNavStyle}
      className={`min-h-screen min-h-dvh flex overflow-x-clip${isDarkDash ? ' dark' : ''}`}
      style={adminCssVars}
    >
      {/* Keyboard Skip Link */}
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-slate-900 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar (hidden when Top-Nav Ribbon mode is active) */}
      {!isTopNavDesktop ? (
        <aside className="hidden lg:block shrink-0 sticky top-0 h-dvh">{renderNavigation(false)}</aside>
      ) : null}

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/45"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full max-w-[calc(100vw-2.5rem)] shadow-2xl">
            {renderNavigation(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {isPreviewingDashboard ? (
          <div
            role="status"
            data-testid="dashboard-theme-preview-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-3 sm:px-6 py-2 text-xs text-amber-950"
          >
            <span className="font-medium">
              Previewing dashboard theme:{' '}
              <strong>{effectiveDashTheme.manifest.name}</strong> ({effectiveDashTheme.manifest.navStyle} · {effectiveAppearance})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canManageSettings}
                onClick={async () => {
                  await activateDashboardThemeWithDependencies(kernel, effectiveDashTheme.manifest.id, {
                    projectId: routeProjectId ?? undefined,
                  });
                  setPreviewDashboardThemeId(null);
                }}
                className="rounded bg-slate-900 px-2.5 py-1 font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                Activate Theme
              </button>
              <button
                type="button"
                onClick={() => setPreviewDashboardThemeId(null)}
                className="rounded border border-amber-400 bg-white px-2.5 py-1 font-semibold text-amber-950 hover:bg-amber-100"
              >
                Exit Preview
              </button>
            </div>
          </div>
        ) : null}

        {snapshot.safeMode ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 sm:gap-4 border-b border-amber-300 bg-amber-50 px-3 sm:px-6 py-2 text-xs text-amber-950"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                <strong>Safe Mode Active:</strong> Non-core plugins paused and Classic CMS fallback active.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/admin';
              }}
              className="rounded border border-amber-400 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100 whitespace-nowrap"
            >
              Exit Safe Mode
            </button>
          </div>
        ) : null}

        {/* Desktop Top Navigation Ribbon (Analytics Studio & Top-Nav Mode) */}
        {isTopNavDesktop ? (
          <div
            data-testid="admin-nav-topnav"
            className="hidden lg:block border-b"
            style={{ backgroundColor: navBg, color: navText, borderColor: navBorder }}
          >
            <div className="mx-auto flex max-w-[1680px] items-center justify-between gap-4 px-5 py-2.5">
              <div className="flex items-center gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => navigateTo('/admin')}
                  className="text-sm font-bold tracking-tight whitespace-nowrap shrink-0"
                >
                  ValdevraCMS Pro
                </button>
                <nav aria-label="Top primary navigation" className="valdevra-scroll-strip flex items-center gap-1">
                  {PRIMARY_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = selectedPrimary === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={() => {
                          setSelectedPrimary(item.id);
                          navigateTo(item.defaultPath);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-opacity"
                        style={
                          active
                            ? { backgroundColor: navActiveBg, color: navActiveText }
                            : { color: navText, opacity: 0.82 }
                        }
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(
                        routeProjectId
                          ? cmsRoutes.projectDashboardTheme(routeProjectId)
                          : cmsRoutes.dashboardTheme()
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap opacity-90 hover:opacity-100"
                  >
                    <Sliders className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Configure</span>
                  </button>
                </nav>
              </div>
              <span className="font-mono text-[10px] opacity-75 whitespace-nowrap">
                {currentUser?.name ?? 'User'}
              </span>
            </div>
            <div className="border-t bg-white/5" style={{ borderColor: navBorder }}>
              <div className="mx-auto flex max-w-[1680px] items-center gap-1 px-5 py-1.5 valdevra-scroll-strip">
                {activeSubmenu.items.map((sub) => {
                  const active = isSubItemActive(sub.path);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => navigateTo(sub.path)}
                      className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                        active ? 'bg-white/20 text-white font-semibold' : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        <header
          className="sticky top-0 z-20 flex min-h-12 items-center justify-between gap-2 sm:gap-4 border-b px-3 sm:px-5 lg:px-6 py-2 sm:py-2.5"
          style={{
            backgroundColor: headerBg,
            borderColor: 'var(--dash-border)',
            color: 'var(--dash-text)',
          }}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <ProjectSwitcher currentProjectId={routeProjectId} />
            {dashConfig.showBreadcrumbs ? (
              <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
                <span className="shrink-0" aria-hidden="true">/</span>
                <span className="truncate font-medium text-slate-700">
                  {breadcrumb}
                </span>
              </div>
            ) : null}
          </div>

          <div ref={headerMenusRef} className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ValdevraSlot
              name="admin.topbar.actions"
              context={{ surface: 'admin', pathname }}
              className="hidden sm:flex items-center gap-2 valdevra-slot-region max-w-[200px] overflow-x-auto"
            />

            {/* Quick Light / Dark Appearance Toggle */}
            {!snapshot.safeMode && canManageSettings ? (
              <button
                type="button"
                aria-label={isDarkDash ? 'Switch admin to light mode' : 'Switch admin to dark mode'}
                title={isDarkDash ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={() => void toggleAppearanceMode()}
                className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 shrink-0"
              >
                {isDarkDash ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            ) : null}

            {/* Quick Dashboard Theme Switcher Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label="Switch dashboard theme"
                aria-expanded={activeHeaderMenu === 'theme'}
                aria-haspopup="menu"
                title="Switch dashboard theme"
                onClick={() =>
                  setActiveHeaderMenu((cur) => (cur === 'theme' ? null : 'theme'))
                }
                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {activeHeaderMenu === 'theme' ? (
                <div
                  role="menu"
                  aria-label="Dashboard theme switcher"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-slate-200 bg-white p-2 shadow-xl z-40"
                >
                  <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-900">Dashboard Theme</span>
                    <button
                      type="button"
                      onClick={() =>
                        navigateTo(
                          routeProjectId
                            ? cmsRoutes.projectDashboardTheme(routeProjectId)
                            : cmsRoutes.dashboardTheme()
                        )
                      }
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Customize
                    </button>
                  </div>
                  <div className="mt-1 space-y-1">
                    {allDashboardThemes.map((t) => {
                      const active = t.manifest.id === effectiveDashTheme.manifest.id;
                      return (
                        <button
                          key={t.manifest.id}
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            setActiveHeaderMenu(null);
                            if (canManageSettings) {
                              setPreviewDashboardThemeId(null);
                              await activateDashboardThemeWithDependencies(kernel, t.manifest.id, {
                                projectId: routeProjectId ?? undefined,
                              });
                            } else {
                              setPreviewDashboardThemeId(t.manifest.id);
                            }
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                            active
                              ? 'bg-slate-100 font-semibold text-slate-900'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className="flex items-center gap-0.5 shrink-0"
                            >
                              {t.previewSwatches.slice(0, 3).map((hex) => (
                                <span
                                  key={hex}
                                  className="h-3 w-3 rounded-sm border border-black/10"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate">{t.manifest.name}</p>
                              <p className="truncate text-[10px] font-normal text-slate-500">
                                {t.manifest.navStyle} · {t.manifest.appearance}
                              </p>
                            </div>
                          </div>
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Real System Alerts & Diagnostics Popover */}
            <div className="relative">
              <button
                type="button"
                aria-label={`System alerts (${totalAlertCount})`}
                aria-expanded={activeHeaderMenu === 'alerts'}
                aria-haspopup="menu"
                title="System alerts & diagnostics"
                onClick={() =>
                  setActiveHeaderMenu((cur) => (cur === 'alerts' ? null : 'alerts'))
                }
                className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                {totalAlertCount > 0 ? (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[9px] font-bold text-white tabular-nums">
                    {totalAlertCount > 9 ? '9+' : totalAlertCount}
                  </span>
                ) : null}
              </button>

              {activeHeaderMenu === 'alerts' ? (
                <div
                  role="menu"
                  aria-label="System alerts and diagnostics"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-lg border border-slate-200 bg-white p-3 shadow-xl z-40 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">
                      System Alerts ({totalAlertCount})
                    </span>
                    <button
                      type="button"
                      onClick={() => navigateTo(cmsRoutes.health())}
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Open Health
                    </button>
                  </div>

                  {totalAlertCount === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">
                      No active warnings, collisions, or quarantined plugins.
                    </p>
                  ) : (
                    <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                      {snapshot.routeCollisions.map((col) => (
                        <div
                          key={`${col.surface}:${col.path}`}
                          className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-950"
                        >
                          <p className="font-semibold">Route Collision</p>
                          <p className="font-mono text-[11px] break-all">
                            {col.path} ({col.winnerPlugin})
                          </p>
                        </div>
                      ))}
                      {snapshot.quarantinedPluginIds.map((pid) => (
                        <div
                          key={pid}
                          className="rounded-md border border-red-200 bg-red-50 p-2 text-red-950"
                        >
                          <p className="font-semibold">Quarantined Plugin</p>
                          <p className="font-mono text-[11px] break-all">{pid}</p>
                        </div>
                      ))}
                      {alertDiagnostics.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className={`rounded-md border p-2 ${
                            log.level === 'error'
                              ? 'border-red-200 bg-red-50 text-red-950'
                              : 'border-amber-200 bg-amber-50 text-amber-950'
                          }`}
                        >
                          <p className="font-semibold">
                            {log.level.toUpperCase()} · {log.source}
                          </p>
                          <p className="mt-0.5 text-[11px]">{log.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              aria-label="Open command palette"
              onClick={() => setCommandPaletteOpen(true)}
              className="inline-flex h-8 sm:h-9 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 sm:px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Commands</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-slate-400">Ctrl+K</kbd>
            </button>

            <ValdevraLink
              href={(() => {
                const target = routeProjectId
                  ? (snapshot.projects ?? []).find((p) => p.id === routeProjectId)
                  : (snapshot.projects ?? []).find((p) => p.id === snapshot.rootProjectId);
                return resolveProjectPreviewHref(target);
              })()}
              aria-label="View live site"
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-md bg-slate-900 px-2.5 sm:px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">View Site</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </ValdevraLink>

            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="hidden min-[380px]:block h-7 w-7 sm:h-8 sm:w-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : null}
          </div>
        </header>

        <main
          id="admin-main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 px-[var(--admin-pad-x)] pt-[var(--admin-pad-y)] pb-20 lg:pb-[var(--admin-pad-y)] max-w-[1600px] 2xl:max-w-[1680px] w-full mx-auto focus:outline-none"
        >
          <ValdevraErrorBoundary
            key={pathname}
            sourceLabel={`Admin View (${breadcrumb})`}
            onError={(err) => {
              kernel?.metrics.increment('cms.ui.errors');
              kernel?.addLog('error', 'admin-shell', `Admin view "${breadcrumb}" crashed.`, err.message);
            }}
          >
            {children}
          </ValdevraErrorBoundary>
        </main>

        {/* Compact Mobile / Tablet Bottom Tab Bar (stays within 15% mobile sticky cap with 48px header) */}
        <nav
          aria-label="Quick admin navigation"
          className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-stretch justify-around border-t border-slate-200 bg-white/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
        >
          {(routeProjectId
            ? [
                { id: 'dashboard', label: 'Overview', path: cmsRoutes.project(routeProjectId), icon: LayoutDashboard },
                { id: 'content', label: 'Content', path: cmsRoutes.projectContent(routeProjectId), icon: Files },
                { id: 'themes', label: 'Themes', path: cmsRoutes.projectThemes(routeProjectId), icon: Palette },
                { id: 'plugins', label: 'Plugins', path: cmsRoutes.projectPlugins(routeProjectId), icon: Puzzle },
              ]
            : [
                { id: 'dashboard', label: 'Studio', path: cmsRoutes.admin(), icon: LayoutDashboard },
                { id: 'projects', label: 'Projects', path: cmsRoutes.projects(), icon: Layers },
                { id: 'domains', label: 'Domains', path: cmsRoutes.domains(), icon: Globe },
                { id: 'catalog', label: 'Catalog', path: cmsRoutes.catalog('plugins'), icon: Store },
              ]
          ).map((item) => {
            const Icon = item.icon;
            const active = selectedPrimary === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigateTo(item.path)}
                className={`flex flex-1 min-w-0 flex-col items-center justify-center gap-0.5 py-1.5 min-h-12 text-[11px] font-medium transition-colors ${
                  active ? 'text-slate-900 font-semibold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Open full admin menu"
            onClick={() => setMobileOpen(true)}
            className="flex flex-1 min-w-0 flex-col items-center justify-center gap-0.5 py-1.5 min-h-12 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors"
          >
            <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-full px-1">More</span>
          </button>
        </nav>
      </div>
      <SnapshotRenderStage />
      <SnapshotStudioAutoRunner />
    </div>
  );
}
