import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  ExternalLink,
  Files,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Menu,
  Navigation,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  Search,
  SearchCheck,
  Settings,
  ShieldCheck,
  Sliders,
  Store,
  X,
} from 'lucide-react';
import { ValdevraErrorBoundary, ValdevraLink, ValdevraSlot } from '@cmsvaldevra/sdk';
import { navigateWithValdevra, useValdevraSearch } from '@/src/core/navigation';
import { useValdevraStore } from '@/src/core/store';

type PrimaryMenuId = 'dashboard' | 'content' | 'themes' | 'plugins' | 'catalog' | 'docs' | 'system';

interface SubMenuItem {
  id: string;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Files,
  Image: ImageIcon,
  Navigation,
  Puzzle,
  ShieldCheck,
  Settings,
  SearchCheck,
  Palette,
  Activity,
  Sliders,
  Store,
  Layers,
  FolderOpen,
  BookOpen,
  Code2,
  Cpu,
};

const PRIMARY_ITEMS: {
  id: PrimaryMenuId;
  label: string;
  defaultPath: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', defaultPath: '/admin', icon: LayoutDashboard },
  { id: 'content', label: 'Content', defaultPath: '/admin/content', icon: Files },
  { id: 'themes', label: 'Themes', defaultPath: '/admin/themes', icon: Palette },
  { id: 'plugins', label: 'Plugins', defaultPath: '/admin/plugins', icon: Puzzle },
  { id: 'catalog', label: 'Catalog', defaultPath: '/admin/catalog?tab=plugins', icon: Store },
  { id: 'docs', label: 'Docs', defaultPath: '/admin/docs', icon: BookOpen },
  { id: 'system', label: 'System', defaultPath: '/admin/settings', icon: Settings },
];

function inferPrimaryMenu(pathname: string, extensionPaths: string[]): PrimaryMenuId {
  if (pathname === '/admin' || pathname === '/admin/') return 'dashboard';
  if (
    pathname.startsWith('/admin/content') ||
    pathname.startsWith('/admin/editor') ||
    pathname.startsWith('/admin/media')
  ) {
    return 'content';
  }
  if (
    pathname.startsWith('/admin/catalog') ||
    pathname === '/admin/themes/catalog' ||
    pathname === '/admin/plugins/catalog' ||
    pathname === '/admin/core/catalog'
  ) {
    return 'catalog';
  }
  if (pathname.startsWith('/admin/themes') || pathname.startsWith('/admin/menus')) {
    return 'themes';
  }
  if (
    pathname.startsWith('/admin/plugins') ||
    pathname.startsWith('/admin/api') ||
    extensionPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return 'plugins';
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
  const { kernel, snapshot, setCommandPaletteOpen } = useValdevraStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentSearch = useValdevraSearch();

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

  if (!snapshot || !kernel) {
    return (
      <div
        data-valdevra-surface="admin"
        className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600"
      >
        Booting ValdevraCMS Pro Microkernel...
      </div>
    );
  }

  const currentUser = kernel.getCurrentUser();
  const userPluginCount = kernel.getUserPluginIds().length;
  const userThemeCount = kernel.getUserThemeIds().length;
  const submenuLayout = snapshot.siteSettings.submenuLayout === 'external' ? 'external' : 'accordion';

  const navigateTo = (targetPath: string) => {
    setMobileOpen(false);
    navigateWithValdevra(targetPath);
  };

  const toggleSubmenuLayout = () => {
    const next = submenuLayout === 'accordion' ? 'external' : 'accordion';
    void kernel.updateSiteSettings({ submenuLayout: next });
  };

  const getSubmenuForPrimary = (primary: PrimaryMenuId): { title: string; items: SubMenuItem[] } => {
    if (primary === 'dashboard') {
      return {
        title: 'Dashboard',
        items: [
          { id: 'dash-overview', label: 'Overview', path: '/admin', icon: LayoutDashboard },
          { id: 'dash-content', label: 'Content Engine', path: '/admin/content', icon: Files },
          {
            id: 'dash-themes',
            label: 'My Themes',
            path: '/admin/themes',
            icon: Palette,
            badge: String(userThemeCount),
          },
          {
            id: 'dash-plugins',
            label: 'My Plugins',
            path: '/admin/plugins',
            icon: Puzzle,
            badge: String(userPluginCount),
          },
        ],
      };
    }

    if (primary === 'content') {
      const contentTypeItems: SubMenuItem[] = snapshot.contentTypes.map((ct) => ({
        id: `ct-${ct.id}`,
        label: ct.name,
        path: `/admin/content?type=${ct.id}`,
        icon: Layers,
        badge: String(snapshot.entries.filter((e) => e.typeId === ct.id).length),
      }));
      return {
        title: 'Content',
        items: [
          {
            id: 'content-all',
            label: 'All Content',
            path: '/admin/content',
            icon: Files,
            badge: String(snapshot.entries.length),
          },
          ...contentTypeItems,
          {
            id: 'content-media',
            label: 'Media Library',
            path: '/admin/media',
            icon: ImageIcon,
            badge: String(snapshot.media.length),
          },
        ],
      };
    }

    if (primary === 'themes') {
      return {
        title: 'Themes',
        items: [
          {
            id: 'themes-library',
            label: 'My Themes',
            path: '/admin/themes',
            icon: Palette,
            badge: String(userThemeCount),
          },
          {
            id: 'themes-menus',
            label: 'Navigation Menus',
            path: '/admin/menus',
            icon: Navigation,
          },
          {
            id: 'themes-api',
            label: 'Theme API',
            path: '/admin/api?tab=theme-api',
            icon: Code2,
          },
        ],
      };
    }

    if (primary === 'plugins') {
      const pluginRoutes = visibleMenuItems
        .filter((item) => item.group === 'Extensions' && item.id !== 'plugins' && item.id !== 'plugins-api')
        .map((item) => ({
          id: `ext-${item.id}`,
          label: item.label,
          path: item.path,
          icon: (item.icon && ICON_MAP[item.icon]) || Puzzle,
        }));

      return {
        title: 'Plugins',
        items: [
          {
            id: 'plugins-library',
            label: 'My Plugins',
            path: '/admin/plugins',
            icon: Puzzle,
            badge: String(userPluginCount),
          },
          {
            id: 'plugins-api',
            label: 'Developer API',
            path: '/admin/api',
            icon: Code2,
          },
          ...pluginRoutes,
        ],
      };
    }

    if (primary === 'catalog') {
      return {
        title: 'Catalog',
        items: [
          {
            id: 'catalog-plugins',
            label: 'Plugin Catalog',
            path: '/admin/catalog?tab=plugins',
            icon: Puzzle,
            badge: String(snapshot.pluginCatalogIds.length),
          },
          {
            id: 'catalog-themes',
            label: 'Theme Catalog',
            path: '/admin/catalog?tab=themes',
            icon: Palette,
            badge: String(snapshot.themeCatalogIds.length),
          },
          {
            id: 'catalog-core',
            label: 'Core Catalog',
            path: '/admin/catalog?tab=core',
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
          { id: 'docs-notice', label: 'Mandatory Rules & Docs', path: '/admin/docs', icon: BookOpen },
          { id: 'docs-dev-api', label: 'Developer API & SDK', path: '/admin/api', icon: Code2 },
          { id: 'docs-theme-api', label: 'Theme API & Tokens', path: '/admin/api?tab=theme-api', icon: Palette },
          { id: 'docs-compliance', label: 'SDK Compliance', path: '/admin/compliance', icon: ShieldCheck },
        ],
      };
    }

    return {
      title: 'System',
      items: [
        { id: 'sys-core-pro', label: 'Core Pro', path: '/admin/core', icon: Cpu, badge: 'PRO' },
        { id: 'sys-settings', label: 'Settings & Backup', path: '/admin/settings', icon: Settings },
        { id: 'sys-users', label: 'Users & RBAC', path: '/admin/users', icon: ShieldCheck },
        { id: 'sys-compliance', label: 'SDK Compliance', path: '/admin/compliance', icon: BookOpen },
        { id: 'sys-health', label: 'System Health', path: '/admin/health', icon: Activity },
      ],
    };
  };

  const activeSubmenu = getSubmenuForPrimary(selectedPrimary);
  const fullLocation = `${pathname}${currentSearch}`;

  const isSubItemActive = (itemPath: string): boolean => {
    if (itemPath === '/admin/catalog?tab=plugins') {
      return (
        pathname === '/admin/plugins/catalog' ||
        (pathname === '/admin/catalog' &&
          !currentSearch.includes('tab=themes') &&
          !currentSearch.includes('tab=core'))
      );
    }
    if (itemPath === '/admin/catalog?tab=themes') {
      return (
        pathname === '/admin/themes/catalog' ||
        (pathname === '/admin/catalog' && currentSearch.includes('tab=themes'))
      );
    }
    if (itemPath === '/admin/catalog?tab=core') {
      return (
        pathname === '/admin/core/catalog' ||
        (pathname === '/admin/catalog' && currentSearch.includes('tab=core'))
      );
    }
    if (itemPath.includes('?')) {
      return fullLocation === itemPath;
    }
    if (itemPath === '/admin') {
      return pathname === '/admin' || pathname === '/admin/';
    }
    if (itemPath === '/admin/content') {
      return pathname === '/admin/content' && !currentSearch.includes('type=');
    }
    if (itemPath === '/admin/themes') {
      return pathname === '/admin/themes';
    }
    if (itemPath === '/admin/plugins') {
      return pathname === '/admin/plugins';
    }
    if (itemPath === '/admin/api') {
      return pathname === '/admin/api' && !currentSearch.includes('tab=theme-api');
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
      className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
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
      className="w-64 shrink-0 bg-slate-900 text-slate-200 flex flex-col justify-between h-full border-r border-slate-800"
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-4">
          <button
            type="button"
            onClick={() => {
              setSelectedPrimary('dashboard');
              setExpandedPrimary('dashboard');
              navigateTo('/admin');
            }}
            className="text-left font-bold tracking-tight text-white text-sm whitespace-nowrap"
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
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <nav aria-label="Primary sections" className="p-2.5 space-y-1">
          {PRIMARY_ITEMS.map((item) => {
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
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  )}
                </button>

                {isExpanded ? (
                  <nav
                    aria-label={`${subMenu.title} submenu`}
                    className="ml-3 pl-2.5 border-l border-slate-700/80 space-y-0.5 py-0.5"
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
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-white text-slate-900 font-semibold shadow-sm'
                              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <SubIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{sub.label}</span>
                          </span>
                          {sub.badge !== undefined ? (
                            <span
                              className={`font-mono text-[10px] tabular-nums shrink-0 ${
                                active ? 'text-slate-600' : 'text-slate-400'
                              }`}
                            >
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

      <div className="border-t border-slate-800 p-3 pb-16 space-y-3 bg-slate-900">
        <div className="text-slate-900">
          <ValdevraSlot
            name="admin.sidebar.footer"
            context={{ surface: 'admin', pathname }}
            className="space-y-2"
          />
        </div>
        <label className="block text-[11px] font-medium text-slate-400">
          Active Session Role
          <select
            aria-label="Switch active user session"
            value={snapshot.activeUserId}
            onChange={(e) => void kernel.switchActiveUser(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-100"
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
        <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
          <span className="font-mono">SDK v1.0.0</span>
          <span className="truncate max-w-[130px] text-slate-300">{currentUser?.name ?? 'User'}</span>
        </div>
      </div>
    </div>
  );

  const renderDualNavigation = (isMobile: boolean) => (
    <div data-testid="admin-nav-external" className="flex h-full">
      {/* Tier 1: Left Big Menu Rail */}
      <div className="w-48 shrink-0 bg-slate-900 text-slate-200 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-4">
            <button
              type="button"
              onClick={() => {
                setSelectedPrimary('dashboard');
                setExpandedPrimary('dashboard');
                navigateTo('/admin');
              }}
              className="text-left font-bold tracking-tight text-white text-sm whitespace-nowrap"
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
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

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
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-800 p-3 pb-16 space-y-2">
          <p className="font-mono text-[10px] text-slate-400">SDK v1.0.0</p>
          <p className="text-[11px] text-slate-300 truncate">{currentUser?.name ?? 'User'}</p>
        </div>
      </div>

      {/* Tier 2: External Right Submenu Panel */}
      <div className="w-52 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between">
        <div>
          <div className="border-b border-slate-200 px-4 py-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Menu
            </p>
            <h2 className="text-sm font-bold text-slate-900 mt-0.5">{activeSubmenu.title}</h2>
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
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <SubIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{sub.label}</span>
                  </span>
                  {sub.badge !== undefined ? (
                    <span
                      className={`font-mono text-[10px] tabular-nums shrink-0 ${
                        active ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {sub.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 p-3 pb-8 space-y-3">
          <ValdevraSlot
            name="admin.sidebar.footer"
            context={{ surface: 'admin', pathname }}
            className="space-y-2"
          />
          <label className="block text-[11px] font-medium text-slate-500">
            Active Session Role
            <select
              aria-label="Switch active user session"
              value={snapshot.activeUserId}
              onChange={(e) => void kernel.switchActiveUser(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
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

  const renderNavigation = (isMobile: boolean) =>
    submenuLayout === 'external' ? renderDualNavigation(isMobile) : renderAccordionNavigation(isMobile);

  return (
    <div
      data-valdevra-surface="admin"
      className="min-h-screen bg-slate-50 text-slate-900 flex"
      style={{ fontFamily: 'var(--font-plus-jakarta), sans-serif' }}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{renderNavigation(false)}</aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full bg-white">{renderNavigation(true)}</aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {snapshot.safeMode ? (
          <div
            role="status"
            className="flex items-center justify-between gap-4 border-b border-amber-300 bg-amber-50 px-6 py-2.5 text-xs text-amber-950"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                <strong>Safe Mode Active:</strong> Non-core plugins paused and fallback theme active.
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

        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 bg-white px-3 sm:px-6 py-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="hidden sm:inline font-medium text-slate-900 shrink-0">Admin</span>
              <span className="hidden sm:inline shrink-0" aria-hidden="true">/</span>
              <span className="truncate font-medium text-slate-900 sm:font-normal sm:text-slate-500">{breadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ValdevraSlot
              name="admin.topbar.actions"
              context={{ surface: 'admin', pathname }}
              className="flex items-center gap-2"
            />
            <button
              type="button"
              aria-label="Open command palette"
              onClick={() => setCommandPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Commands</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-slate-400">Ctrl+K</kbd>
            </button>

            <ValdevraLink
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <span>View Site</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </ValdevraLink>

            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : null}
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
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
      </div>
    </div>
  );
}
