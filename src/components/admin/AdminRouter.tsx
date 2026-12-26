import React, { Suspense, lazy, useEffect, useMemo } from 'react';
import { ValdevraLoadingPage } from '@/src/plugins/valdevra-loading-page/components/LoadingSpinner';
import { ValdevraErrorBoundary, ValdevraLink } from '@cmsvaldevra/sdk';
import {
  navigateWithValdevra,
  useValdevraPathname,
  useValdevraSearch,
} from '@/src/core/navigation';
import { matchPluginRoute, parseQueryString } from '@/src/core/routing';
import {
  cmsRoutes,
  formatAdminDocumentTitle,
  isValidCoreProBuiltinSection,
  parseAdminRoute,
  resolveLegacyRedirect,
} from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { AdminShell } from './AdminShell';

const StudioDashboardView = lazy(() =>
  import('./projects/StudioDashboardView').then((mod) => ({ default: mod.StudioDashboardView }))
);
const ProjectsStudioView = lazy(() =>
  import('./projects/ProjectsStudioView').then((mod) => ({ default: mod.ProjectsStudioView }))
);
const CreateProjectWizard = lazy(() =>
  import('./projects/CreateProjectWizard').then((mod) => ({ default: mod.CreateProjectWizard }))
);
const ProjectOverviewView = lazy(() =>
  import('./projects/ProjectOverviewView').then((mod) => ({ default: mod.ProjectOverviewView }))
);
const ProjectOperationsView = lazy(() =>
  import('./projects/ProjectOperationsView').then((mod) => ({ default: mod.ProjectOperationsView }))
);
const ProjectPackagesView = lazy(() =>
  import('./projects/ProjectPackagesView').then((mod) => ({ default: mod.ProjectPackagesView }))
);
const MultiDatabaseWorkspace = lazy(() =>
  import('@/src/plugins/valdevra-multi-database/components/MultiDatabaseWorkspace').then((mod) => ({
    default: mod.MultiDatabaseWorkspace,
  }))
);
const ContentManagerView = lazy(() =>
  import('./ContentManagerView').then((mod) => ({ default: mod.ContentManagerView }))
);
const ContentTypeBuilderPage = lazy(() =>
  import('./ContentTypeBuilderPage').then((mod) => ({ default: mod.ContentTypeBuilderPage }))
);
const BlockEditorView = lazy(() =>
  import('./BlockEditorView').then((mod) => ({ default: mod.BlockEditorView }))
);
const MediaLibraryView = lazy(() =>
  import('./MediaLibraryView').then((mod) => ({ default: mod.MediaLibraryView }))
);
const MenuBuilderView = lazy(() =>
  import('./MenuBuilderView').then((mod) => ({ default: mod.MenuBuilderView }))
);
const ExtensionsHealthView = lazy(() =>
  import('./ExtensionsHealthView').then((mod) => ({ default: mod.ExtensionsHealthView }))
);
const ThemesManagerView = lazy(() =>
  import('./ThemesManagerView').then((mod) => ({ default: mod.ThemesManagerView }))
);
const ThemeSettingsPage = lazy(() =>
  import('./ThemeSettingsPage').then((mod) => ({ default: mod.ThemeSettingsPage }))
);
const DashboardThemeSettingsPage = lazy(() =>
  import('./DashboardThemeSettingsPage').then((mod) => ({ default: mod.DashboardThemeSettingsPage }))
);
const PluginsManagerView = lazy(() =>
  import('./PluginsManagerView').then((mod) => ({ default: mod.PluginsManagerView }))
);
const PluginSettingsPage = lazy(() =>
  import('./PluginSettingsPage').then((mod) => ({ default: mod.PluginSettingsPage }))
);
const InstallExternalPage = lazy(() =>
  import('./InstallExternalPage').then((mod) => ({ default: mod.InstallExternalPage }))
);
const CatalogView = lazy(() =>
  import('./CatalogView').then((mod) => ({ default: mod.CatalogView }))
);
const RbacUsersView = lazy(() =>
  import('./RbacUsersView').then((mod) => ({ default: mod.RbacUsersView }))
);
const SettingsBackupView = lazy(() =>
  import('./SettingsBackupView').then((mod) => ({ default: mod.SettingsBackupView }))
);
const DeveloperApiView = lazy(() =>
  import('./DeveloperApiView').then((mod) => ({ default: mod.DeveloperApiView }))
);
const DocsHubView = lazy(() =>
  import('./DocsHubView').then((mod) => ({ default: mod.DocsHubView }))
);
const CoreProView = lazy(() =>
  import('./CoreProView').then((mod) => ({ default: mod.CoreProView }))
);
const DeveloperWorkspaceView = lazy(() =>
  import('@/src/catalog/dashboard-themes/ai-web-builder-pro/components/DeveloperWorkspace').then((mod) => ({
    default: mod.DeveloperWorkspace,
  }))
);
const AIBuilderWorkspaceView = lazy(() =>
  import('@/src/catalog/dashboard-themes/ai-web-builder-pro/components/AIBuilderWorkspace').then((mod) => ({
    default: mod.AIBuilderWorkspace,
  }))
);
const AgentWorkflowStudioView = lazy(() =>
  import('@/src/catalog/dashboard-themes/ai-web-builder-pro/components/AgentWorkflowStudio').then((mod) => ({
    default: mod.AgentWorkflowStudio,
  }))
);

function AdminViewFallback() {
  return <ValdevraLoadingPage scope="workspace" className="py-12" />;
}

const API_TAB_LABELS: Record<string, string> = {
  builder: 'Extension Builder',
  'plugin-api': 'Plugin API',
  'theme-api': 'Theme API',
  structure: 'Folder Structure',
  'sdk-types': 'SDK Types',
  validator: 'Validator',
};

const DOCS_CHAPTER_LABELS: Record<string, string> = {
  all: 'All Docs',
  start: 'Getting Started',
  'plugin-guide': 'Build a Plugin',
  'theme-guide': 'Build a Theme',
  'sdk-api': 'SDK API Explorer',
  concepts: 'Concepts',
  security: 'Security & Verification',
  faq: 'Rejections & FAQ',
};

const SETTINGS_SECTION_LABELS: Record<string, string> = {
  general: 'General',
  plugins: 'Plugins',
  api: 'External APIs',
  backup: 'Backup & Restore',
};

export function AdminRouter() {
  const pathname = useValdevraPathname() || '/admin';
  const search = useValdevraSearch();
  const { kernel, snapshot, setActiveProjectId } = useValdevraStore();

  const queryParams = useMemo(() => parseQueryString(search), [search]);
  const parsedRoute = useMemo(() => parseAdminRoute(pathname), [pathname]);
  const rootProjectId = snapshot?.rootProjectId ?? 'project-default';

  const activeRouteProjectId = useMemo(() => {
    switch (parsedRoute.kind) {
      case 'project-overview':
      case 'project-content':
      case 'project-content-new-type':
      case 'project-content-entry':
      case 'project-media':
      case 'project-menus':
      case 'project-themes':
      case 'project-themes-install':
      case 'project-theme-settings':
      case 'project-dashboard-themes':
      case 'project-dashboard-theme':
      case 'project-dashboard-theme-settings':
      case 'project-plugins':
      case 'project-packages':
      case 'project-plugins-install':
      case 'project-plugin-settings':
      case 'project-core':
      case 'project-api':
      case 'project-catalog':
      case 'project-databases':
      case 'project-section':
      case 'project-ext':
        return parsedRoute.projectId;
      default:
        return null;
    }
  }, [parsedRoute]);

  // Synchronize isolated kernel working context with the active project route
  useEffect(() => {
    if (!kernel || !snapshot?.booted) return;
    setActiveProjectId(activeRouteProjectId);
    const currentKernelCtx = snapshot.activeProjectContextId ?? null;
    if (activeRouteProjectId && currentKernelCtx !== activeRouteProjectId) {
      void kernel.switchProjectContext(activeRouteProjectId);
    } else if (!activeRouteProjectId && currentKernelCtx !== null) {
      void kernel.switchProjectContext(null);
    }
  }, [activeRouteProjectId, kernel, setActiveProjectId, snapshot?.activeProjectContextId, snapshot?.booted]);

  // Redirect legacy root-level website content routes into the active Root Project context
  useEffect(() => {
    if (parsedRoute.kind === 'content') {
      navigateWithValdevra(cmsRoutes.projectContent(rootProjectId, queryParams), { replace: true });
    } else if (parsedRoute.kind === 'content-new-type') {
      navigateWithValdevra(cmsRoutes.projectContentNewType(rootProjectId), { replace: true });
    } else if (parsedRoute.kind === 'content-entry') {
      navigateWithValdevra(cmsRoutes.projectContentEntry(rootProjectId, parsedRoute.entryId), { replace: true });
    } else if (parsedRoute.kind === 'media') {
      navigateWithValdevra(cmsRoutes.projectMedia(rootProjectId), { replace: true });
    } else if (parsedRoute.kind === 'menus') {
      navigateWithValdevra(cmsRoutes.projectMenus(rootProjectId), { replace: true });
    }
  }, [parsedRoute, queryParams, rootProjectId]);

  // Automatic legacy alias & trailing-slash normalization (replaceState so Back button stays clean)
  const legacyRedirect = useMemo(
    () =>
      resolveLegacyRedirect(pathname, search, {
        activeThemeId: snapshot?.activeThemeId,
      }),
    [pathname, search, snapshot?.activeThemeId]
  );

  useEffect(() => {
    if (legacyRedirect) {
      navigateWithValdevra(legacyRedirect, { replace: true });
    }
  }, [legacyRedirect]);

  let breadcrumb = 'Studio Overview';
  let content: React.ReactNode = <StudioDashboardView />;
  let boundaryKey = pathname;

  // Check plugin-registered admin routes first (supports exact, :param, and * patterns)
  const matchedPlugin = matchPluginRoute(snapshot?.adminRoutes ?? [], pathname);

  if (matchedPlugin && kernel) {
    const { route: pluginRoute, params } = matchedPlugin;
    breadcrumb = pluginRoute.title;
    if (pluginRoute.permission && !kernel.can(pluginRoute.permission)) {
      content = (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <p className="font-semibold">Access Restricted</p>
          <p className="mt-1 text-xs">
            Your active role lacks the required{' '}
            <code className="font-mono font-semibold">{pluginRoute.permission}</code> permission to view{' '}
            {pluginRoute.title}.
          </p>
        </div>
      );
    } else {
      const PluginComp = pluginRoute.Component;
      content = (
        <ValdevraErrorBoundary
          sourceLabel={`Plugin Route "${pluginRoute.path}"`}
          pluginId={pluginRoute.registeredBy}
          onDisablePlugin={async (id) => {
            if (activeRouteProjectId) {
              await kernel.deactivatePluginInProject(activeRouteProjectId, id);
            } else {
              await kernel.deactivatePlugin(id);
            }
          }}
          onError={(err) => {
            kernel.metrics.increment('cms.ui.errors');
            const src = pluginRoute.registeredBy ?? `plugin-route:${pluginRoute.path}`;
            kernel.addLog('error', src, `Plugin admin route "${pluginRoute.path}" crashed.`, err.message);
            if (pluginRoute.registeredBy) {
              kernel.recordPluginRuntimeError(pluginRoute.registeredBy, err.message, err.stack);
            }
          }}
        >
          <PluginComp pathname={pathname} params={params} query={queryParams} />
        </ValdevraErrorBoundary>
      );
    }
  } else {
    const route = parsedRoute;
    switch (route.kind) {
      case 'dashboard':
        breadcrumb = 'Studio Overview';
        content = <StudioDashboardView />;
        break;
      case 'workspace':
        breadcrumb = 'Developer Workspace';
        content = <DeveloperWorkspaceView />;
        break;
      case 'ai-builder':
        breadcrumb = 'AI Builder';
        content = <AIBuilderWorkspaceView />;
        break;
      case 'agent-studio':
        breadcrumb = 'Agent & Workflow Studio';
        content = <AgentWorkflowStudioView />;
        break;
      case 'projects':
        breadcrumb = 'Projects';
        content = <ProjectsStudioView mode="projects" />;
        break;
      case 'domains':
        breadcrumb = 'Domains & Routing';
        content = <ProjectsStudioView mode="domains" />;
        break;
      case 'project-new':
        breadcrumb = 'Projects / Create Project';
        content = <CreateProjectWizard />;
        break;
      case 'project-overview': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `Projects / ${proj?.name ?? route.projectId}`;
        boundaryKey = `/admin/projects/${route.projectId}`;
        content = <ProjectOverviewView projectId={route.projectId} />;
        break;
      }
      case 'project-content': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Content`;
        boundaryKey = `/admin/projects/${route.projectId}/content`;
        content = <ContentManagerView />;
        break;
      }
      case 'project-content-new-type': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / New Content Type`;
        boundaryKey = `/admin/projects/${route.projectId}/content/new-type`;
        content = <ContentTypeBuilderPage />;
        break;
      }
      case 'project-content-entry': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Block Editor`;
        boundaryKey = `/admin/projects/${route.projectId}/content/${route.entryId}`;
        content = <BlockEditorView entryId={route.entryId} />;
        break;
      }
      case 'project-media': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Media Library`;
        boundaryKey = `/admin/projects/${route.projectId}/media`;
        content = <MediaLibraryView />;
        break;
      }
      case 'project-menus': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Navigation Menus`;
        boundaryKey = `/admin/projects/${route.projectId}/menus`;
        content = <MenuBuilderView />;
        break;
      }
      case 'project-themes': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Themes`;
        boundaryKey = `/admin/projects/${route.projectId}/themes`;
        content = <ThemesManagerView initialTab="website" />;
        break;
      }
      case 'project-theme-settings': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        const t =
          kernel?.getThemeById(route.themeId) ??
          kernel?.getCatalogThemeEntry(route.themeId)?.theme;
        breadcrumb = `${proj?.name ?? route.projectId} / Themes / ${t?.manifest.name ?? route.themeId}`;
        boundaryKey = `/admin/projects/${route.projectId}/themes/${route.themeId}`;
        content = (
          <ThemeSettingsPage
            themeId={route.themeId}
            sectionId={route.sectionId}
            source="library"
          />
        );
        break;
      }
      case 'project-plugins': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Plugins`;
        boundaryKey = `/admin/projects/${route.projectId}/plugins`;
        content = <PluginsManagerView />;
        break;
      }
      case 'project-packages': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Packages`;
        boundaryKey = `/admin/projects/${route.projectId}/packages`;
        content = <ProjectPackagesView key={route.projectId} projectId={route.projectId} />;
        break;
      }
      case 'project-plugin-settings': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        const p =
          kernel?.getPluginById(route.pluginId) ??
          kernel?.getCatalogPluginEntry(route.pluginId)?.plugin;
        breadcrumb = `${proj?.name ?? route.projectId} / Plugins / ${p?.manifest.name ?? route.pluginId}`;
        boundaryKey = `/admin/projects/${route.projectId}/plugins/${route.pluginId}`;
        content = (
          <PluginSettingsPage
            pluginId={route.pluginId}
            sectionId={route.sectionId}
            source="library"
          />
        );
        break;
      }
      case 'project-themes-install': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Themes / Install External Theme`;
        boundaryKey = `/admin/projects/${route.projectId}/themes/install`;
        content = <InstallExternalPage expectedKind="theme" />;
        break;
      }
      case 'project-dashboard-themes': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Dashboard Themes`;
        boundaryKey = `/admin/projects/${route.projectId}/dashboard-themes`;
        content = <ThemesManagerView initialTab="dashboard" />;
        break;
      }
      case 'project-dashboard-theme': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = route.sectionId
          ? `${proj?.name ?? route.projectId} / Dashboard Theme / ${route.sectionId}`
          : `${proj?.name ?? route.projectId} / Dashboard Theme`;
        boundaryKey = `/admin/projects/${route.projectId}/dashboard-theme`;
        content = <DashboardThemeSettingsPage sectionId={route.sectionId} source="active" />;
        break;
      }
      case 'project-dashboard-theme-settings': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        const dt = kernel?.getDashboardThemeById(route.themeId);
        const name = dt?.manifest.name ?? route.themeId;
        breadcrumb = route.sectionId
          ? `${proj?.name ?? route.projectId} / Dashboard Themes / ${name} / ${route.sectionId}`
          : `${proj?.name ?? route.projectId} / Dashboard Themes / ${name}`;
        boundaryKey = `/admin/projects/${route.projectId}/dashboard-themes/${route.themeId}`;
        content = (
          <DashboardThemeSettingsPage
            themeId={route.themeId}
            sectionId={route.sectionId}
            source="library"
          />
        );
        break;
      }
      case 'project-plugins-install': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Plugins / Install External Plugin`;
        boundaryKey = `/admin/projects/${route.projectId}/plugins/install`;
        content = <InstallExternalPage expectedKind="plugin" />;
        break;
      }
      case 'project-core': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = route.sectionId
          ? `${proj?.name ?? route.projectId} / Core Pro / ${route.sectionId}`
          : `${proj?.name ?? route.projectId} / Core Pro`;
        boundaryKey = `/admin/projects/${route.projectId}/core`;
        content = <CoreProView initialSection={route.sectionId ?? 'overview'} />;
        break;
      }
      case 'project-api': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Developer API / ${API_TAB_LABELS[route.tab] ?? route.tab}`;
        boundaryKey = `/admin/projects/${route.projectId}/api`;
        content = <DeveloperApiView initialTab={route.tab} />;
        break;
      }
      case 'project-catalog': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Catalog / ${route.tab}`;
        boundaryKey = `/admin/projects/${route.projectId}/catalog`;
        content = <CatalogView initialTab={route.tab} />;
        break;
      }
      case 'project-databases': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        breadcrumb = `${proj?.name ?? route.projectId} / Multi-Database`;
        boundaryKey = `/admin/projects/${route.projectId}/databases`;
        content = <MultiDatabaseWorkspace key={route.projectId} projectId={route.projectId} />;
        break;
      }
      case 'project-section': {
        const proj = (snapshot?.projects ?? []).find((p) => p.id === route.projectId);
        const sectionLabelMap: Record<string, string> = {
          domains: 'Domains',
          dns: 'DNS Records',
          deployments: 'Deployments',
          environments: 'Environments',
          apis: 'API Keys',
          backups: 'Backups',
          monitoring: 'Monitoring',
          users: 'Users & Roles',
          settings: 'Settings',
        };
        breadcrumb = `${proj?.name ?? route.projectId} / ${sectionLabelMap[route.section] ?? route.section}`;
        boundaryKey = `/admin/projects/${route.projectId}/ops`;
        content = <ProjectOperationsView key={route.projectId} projectId={route.projectId} section={route.section} />;
        break;
      }
      case 'dashboard-theme':
        breadcrumb = route.sectionId
          ? `Appearance / Dashboard Theme / ${route.sectionId}`
          : 'Appearance / Dashboard Theme';
        boundaryKey = '/admin/dashboard-theme';
        content = <DashboardThemeSettingsPage sectionId={route.sectionId} source="active" />;
        break;
      case 'content':
        breadcrumb = 'Content Engine';
        content = <ContentManagerView />;
        break;
      case 'content-new-type':
        breadcrumb = 'Content Engine / New Content Type';
        content = <ContentTypeBuilderPage />;
        break;
      case 'content-entry':
        breadcrumb = 'Content Engine / Block Editor';
        boundaryKey = `/admin/content/${route.entryId}`;
        content = <BlockEditorView entryId={route.entryId} />;
        break;
      case 'media':
        breadcrumb = 'Media Library';
        content = <MediaLibraryView />;
        break;
      case 'menus':
        breadcrumb = 'Navigation Menus';
        content = <MenuBuilderView />;
        break;
      case 'themes':
        breadcrumb = 'Themes / My Themes';
        content = <ThemesManagerView initialTab="website" />;
        break;
      case 'dashboard-themes':
        breadcrumb = 'Themes / Dashboard Themes';
        content = <ThemesManagerView initialTab="dashboard" />;
        break;
      case 'dashboard-theme-settings': {
        const dt = kernel?.getDashboardThemeById(route.themeId);
        const name = dt?.manifest.name ?? route.themeId;
        breadcrumb = route.sectionId
          ? `Themes / Dashboard Themes / ${name} / ${route.sectionId}`
          : `Themes / Dashboard Themes / ${name}`;
        boundaryKey = `/admin/themes/dashboard/${route.themeId}`;
        content = (
          <DashboardThemeSettingsPage
            themeId={route.themeId}
            sectionId={route.sectionId}
            source="library"
          />
        );
        break;
      }
      case 'themes-install':
        breadcrumb = 'Themes / Install External Theme';
        content = <InstallExternalPage expectedKind="theme" />;
        break;
      case 'theme-settings': {
        const t =
          kernel?.getThemeById(route.themeId) ??
          kernel?.getCatalogThemeEntry(route.themeId)?.theme;
        const themeName = t?.manifest.name ?? route.themeId;
        breadcrumb = route.sectionId
          ? `Themes / ${themeName} / ${route.sectionId}`
          : `Themes / ${themeName}`;
        // Key by themeId only so switching section tabs keeps the workspace mounted cleanly
        boundaryKey = `/admin/themes/${route.themeId}`;
        content = (
          <ThemeSettingsPage
            themeId={route.themeId}
            sectionId={route.sectionId}
            source="library"
          />
        );
        break;
      }
      case 'plugins':
        breadcrumb = 'Plugins / My Plugins';
        content = <PluginsManagerView />;
        break;
      case 'plugins-install':
        breadcrumb = 'Plugins / Install External Plugin';
        content = <InstallExternalPage expectedKind="plugin" />;
        break;
      case 'plugin-settings': {
        const p =
          kernel?.getPluginById(route.pluginId) ??
          kernel?.getCatalogPluginEntry(route.pluginId)?.plugin;
        const pluginName = p?.manifest.name ?? route.pluginId;
        breadcrumb = route.sectionId
          ? `Plugins / ${pluginName} / ${route.sectionId}`
          : `Plugins / ${pluginName}`;
        boundaryKey = `/admin/plugins/${route.pluginId}`;
        content = (
          <PluginSettingsPage
            pluginId={route.pluginId}
            sectionId={route.sectionId}
            source="library"
          />
        );
        break;
      }
      case 'catalog':
        breadcrumb =
          route.tab === 'all'
            ? 'Catalog / All'
            : route.tab === 'master-plugins'
              ? 'Catalog / Master'
              : route.tab === 'framework-packages'
                ? 'Catalog / Packages'
                : route.tab === 'themes'
                ? 'Catalog / Themes'
                : route.tab === 'dashboard-themes'
                  ? 'Catalog / Themes / Dashboard'
                  : route.tab === 'dashboard-plugins'
                    ? 'Catalog / Plugins / Dashboard'
                    : route.tab === 'widgets'
                      ? 'Catalog / Widgets'
                      : route.tab === 'website-widgets'
                        ? 'Catalog / Widgets / Website'
                        : route.tab === 'dashboard-widgets'
                          ? 'Catalog / Widgets / Dashboard'
                          : route.tab === 'core'
                            ? 'Catalog / Core'
                            : 'Catalog / Plugins';
        content = <CatalogView initialTab={route.tab} />;
        break;
      case 'catalog-dashboard-theme': {
        const dt = kernel?.getDashboardThemeById(route.themeId);
        breadcrumb = `Catalog / Themes / ${dt?.manifest.name ?? route.themeId}`;
        boundaryKey = `/admin/catalog/dashboard-themes/${route.themeId}`;
        content = (
          <DashboardThemeSettingsPage
            themeId={route.themeId}
            sectionId={route.sectionId}
            source="catalog"
          />
        );
        break;
      }
      case 'catalog-theme': {
        const t =
          kernel?.getThemeById(route.themeId) ??
          kernel?.getCatalogThemeEntry(route.themeId)?.theme;
        breadcrumb = `Catalog / Theme Catalog / ${t?.manifest.name ?? route.themeId}`;
        boundaryKey = `/admin/catalog/themes/${route.themeId}`;
        content = (
          <ThemeSettingsPage
            themeId={route.themeId}
            sectionId={route.sectionId}
            source="catalog"
          />
        );
        break;
      }
      case 'catalog-plugin': {
        const p =
          kernel?.getPluginById(route.pluginId) ??
          kernel?.getCatalogPluginEntry(route.pluginId)?.plugin;
        breadcrumb = `Catalog / Plugin Catalog / ${p?.manifest.name ?? route.pluginId}`;
        boundaryKey = `/admin/catalog/plugins/${route.pluginId}`;
        content = (
          <PluginSettingsPage
            pluginId={route.pluginId}
            sectionId={route.sectionId}
            source="catalog"
          />
        );
        break;
      }
      case 'api': {
        const tabLabel = API_TAB_LABELS[route.tab] ?? route.tab;
        breadcrumb =
          route.tab === 'theme-api'
            ? 'Themes / Theme API'
            : `Plugins / Developer API / ${tabLabel}`;
        boundaryKey = '/admin/api';
        content = <DeveloperApiView initialTab={route.tab} />;
        break;
      }
      case 'docs': {
        const chapLabel = DOCS_CHAPTER_LABELS[route.chapter] ?? route.chapter;
        breadcrumb = route.chapter === 'all' ? 'Docs / Extension Rules' : `Docs / ${chapLabel}`;
        boundaryKey = '/admin/docs';
        content = <DocsHubView initialChapter={route.chapter} />;
        break;
      }
      case 'settings': {
        const secLabel = SETTINGS_SECTION_LABELS[route.section] ?? route.section;
        breadcrumb = route.section === 'general' ? 'Settings & Backup' : `Settings / ${secLabel}`;
        boundaryKey = '/admin/settings';
        content = <SettingsBackupView initialSection={route.section} />;
        break;
      }
      case 'compliance':
        breadcrumb = 'SDK Compliance';
        content = <ExtensionsHealthView initialTab="compliance" />;
        break;
      case 'health':
        breadcrumb = 'System Health';
        content = <ExtensionsHealthView initialTab="health" />;
        break;
      case 'extensions':
        breadcrumb = `Themes & Plugins / ${route.tab}`;
        boundaryKey = '/admin/extensions';
        content = <ExtensionsHealthView initialTab={route.tab} />;
        break;
      case 'users':
        breadcrumb = 'Users & RBAC';
        content = <RbacUsersView />;
        break;
      case 'core': {
        const isBuiltIn = isValidCoreProBuiltinSection(route.sectionId);
        const isDynamicCorePlugin = (snapshot?.enabledCorePlugins ?? []).includes(route.sectionId);
        const validSection = isBuiltIn || isDynamicCorePlugin ? route.sectionId : 'overview';
        breadcrumb =
          validSection === 'overview'
            ? 'System / Core Pro'
            : `System / Core Pro / ${validSection}`;
        boundaryKey = '/admin/core';
        content = <CoreProView initialSection={validSection} />;
        break;
      }
      default:
        breadcrumb = 'Route Not Found';
        content = (
          <div className="rounded-lg border border-slate-200 bg-white p-8 space-y-3">
            <h1 className="text-lg font-semibold text-slate-900">Admin Route Not Found</h1>
            <p className="text-sm text-slate-600">
              No active core view or enabled plugin registered{' '}
              <code className="font-mono text-xs">{pathname}</code>.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <ValdevraLink
                href={cmsRoutes.admin()}
                className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Back to Dashboard
              </ValdevraLink>
              <ValdevraLink
                href={cmsRoutes.plugins()}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open Plugins
              </ValdevraLink>
            </div>
          </div>
        );
        break;
    }
  }

  // Synchronize browser tab title with current Admin page/settings window
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = formatAdminDocumentTitle(breadcrumb);
  }, [breadcrumb]);

  return (
    <AdminShell pathname={pathname} breadcrumb={breadcrumb}>
      <ValdevraErrorBoundary
        key={boundaryKey}
        sourceLabel={`Admin View "${breadcrumb}"`}
        onError={(err) => {
          kernel?.metrics.increment('cms.ui.errors');
          kernel?.addLog('error', `admin:${pathname}`, `Admin view "${breadcrumb}" crashed.`, err.message);
        }}
      >
        <Suspense fallback={<AdminViewFallback />}>{content}</Suspense>
      </ValdevraErrorBoundary>
    </AdminShell>
  );
}
