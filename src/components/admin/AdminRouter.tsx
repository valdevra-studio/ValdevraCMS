import React, { Suspense, lazy, useMemo } from 'react';
import { ValdevraErrorBoundary, ValdevraLink } from '@cmsvaldevra/sdk';
import { useValdevraPathname, useValdevraSearch } from '@/src/core/navigation';
import { matchPluginRoute, parseQueryString } from '@/src/core/routing';
import { useValdevraStore } from '@/src/core/store';
import { AdminShell } from './AdminShell';
import type { DeveloperApiTab } from './DeveloperApiView';
import type { CoreProSectionId } from '@/src/modules/core-pro';

const DashboardView = lazy(() =>
  import('./DashboardView').then((mod) => ({ default: mod.DashboardView }))
);
const ContentManagerView = lazy(() =>
  import('./ContentManagerView').then((mod) => ({ default: mod.ContentManagerView }))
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
const PluginsManagerView = lazy(() =>
  import('./PluginsManagerView').then((mod) => ({ default: mod.PluginsManagerView }))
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

function AdminViewFallback() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-8 text-sm text-slate-600">
      Loading workspace view...
    </div>
  );
}

export function AdminRouter() {
  const pathname = useValdevraPathname() || '/admin';
  const search = useValdevraSearch();
  const { kernel, snapshot } = useValdevraStore();

  const queryParams = useMemo(() => parseQueryString(search), [search]);

  let breadcrumb = 'Dashboard';
  let content: React.ReactNode = <DashboardView />;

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
          onDisablePlugin={(id) => kernel.deactivatePlugin(id)}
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
  } else if (pathname === '/admin' || pathname === '/admin/') {
    breadcrumb = 'Dashboard';
    content = <DashboardView />;
  } else if (pathname === '/admin/content') {
    breadcrumb = 'Content Engine';
    content = <ContentManagerView />;
  } else if (pathname.startsWith('/admin/editor/')) {
    const entryId = pathname.replace('/admin/editor/', '').split('/')[0] ?? '';
    breadcrumb = 'Block Editor';
    content = <BlockEditorView entryId={entryId} />;
  } else if (pathname === '/admin/media') {
    breadcrumb = 'Media Library';
    content = <MediaLibraryView />;
  } else if (pathname === '/admin/menus') {
    breadcrumb = 'Navigation Menus';
    content = <MenuBuilderView />;
  } else if (pathname === '/admin/themes' || pathname === '/admin/themes/settings') {
    breadcrumb = 'Themes / My Themes';
    content = <ThemesManagerView />;
  } else if (pathname === '/admin/themes/catalog') {
    breadcrumb = 'Catalog / Theme Catalog';
    content = <CatalogView initialTab="themes" />;
  } else if (pathname === '/admin/plugins' || pathname === '/admin/plugins/settings') {
    breadcrumb = 'Plugins / My Plugins';
    content = <PluginsManagerView />;
  } else if (pathname === '/admin/api' || pathname.startsWith('/admin/api/')) {
    const requestedTab = queryParams.tab as DeveloperApiTab | undefined;
    const validTab: DeveloperApiTab =
      requestedTab &&
      ['builder', 'plugin-api', 'theme-api', 'structure', 'sdk-types', 'validator'].includes(requestedTab)
        ? requestedTab
        : 'builder';
    breadcrumb = validTab === 'theme-api' ? 'Themes / Theme API' : 'Plugins / Developer API';
    content = <DeveloperApiView initialTab={validTab} />;
  } else if (pathname === '/admin/plugins/catalog') {
    breadcrumb = 'Catalog / Plugin Catalog';
    content = <CatalogView initialTab="plugins" />;
  } else if (pathname === '/admin/core/catalog') {
    breadcrumb = 'Catalog / Core Catalog';
    content = <CatalogView initialTab="core" />;
  } else if (pathname === '/admin/catalog') {
    const requestedCatalogTab =
      queryParams.tab === 'themes'
        ? 'themes'
        : queryParams.tab === 'core'
          ? 'core'
          : 'plugins';
    breadcrumb =
      requestedCatalogTab === 'themes'
        ? 'Catalog / Theme Catalog'
        : requestedCatalogTab === 'core'
          ? 'Catalog / Core Catalog'
          : 'Catalog / Plugin Catalog';
    content = <CatalogView initialTab={requestedCatalogTab} />;
  } else if (pathname === '/admin/docs' || pathname.startsWith('/admin/docs/')) {
    breadcrumb = 'Docs / Extension Rules';
    content = <DocsHubView />;
  } else if (pathname === '/admin/compliance') {
    breadcrumb = 'SDK Compliance';
    content = <ExtensionsHealthView initialTab="compliance" />;
  } else if (pathname === '/admin/health') {
    breadcrumb = 'System Health';
    content = <ExtensionsHealthView initialTab="health" />;
  } else if (pathname === '/admin/extensions') {
    breadcrumb = 'Themes & Plugins';
    content = <ExtensionsHealthView />;
  } else if (pathname === '/admin/users') {
    breadcrumb = 'Users & RBAC';
    content = <RbacUsersView />;
  } else if (pathname === '/admin/core' || pathname.startsWith('/admin/core/')) {
    const requestedSection = queryParams.section;
    const builtInSections: readonly CoreProSectionId[] = [
      'overview',
      'core-catalog',
      'content-engine',
      'admin-governance',
      'plugin-mesh',
      'npm-libraries',
      'observability',
      'security-policy',
      'compatibility',
    ];
    const isBuiltIn =
      requestedSection && (builtInSections as readonly string[]).includes(requestedSection);
    const isDynamicCorePlugin =
      requestedSection && (snapshot?.enabledCorePlugins ?? []).includes(requestedSection);
    const validSection: string =
      isBuiltIn || isDynamicCorePlugin ? requestedSection : 'overview';
    breadcrumb = 'System / Core Pro';
    content = <CoreProView key={validSection} initialSection={validSection} />;
  } else if (pathname === '/admin/settings') {
    breadcrumb = 'Settings & Backup';
    content = <SettingsBackupView />;
  } else {
    breadcrumb = 'Route Not Found';
    content = (
      <div className="rounded-lg border border-slate-200 bg-white p-8 space-y-3">
        <h1 className="text-lg font-semibold text-slate-900">Admin Route Not Found</h1>
        <p className="text-sm text-slate-600">
          No active core view or enabled plugin registered <code className="font-mono text-xs">{pathname}</code>.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <ValdevraLink
            href="/admin"
            className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Back to Dashboard
          </ValdevraLink>
          <ValdevraLink
            href="/admin/plugins"
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Open Plugins
          </ValdevraLink>
        </div>
      </div>
    );
  }

  return (
    <AdminShell pathname={pathname} breadcrumb={breadcrumb}>
      <ValdevraErrorBoundary
        key={pathname}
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
