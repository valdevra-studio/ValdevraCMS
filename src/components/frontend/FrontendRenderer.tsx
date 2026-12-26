import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ValdevraLoadingPage } from '@/src/plugins/valdevra-loading-page/components/LoadingSpinner';
import { readValdevraSsrData } from '@valdevra/react';
import {
  ValdevraErrorBoundary,
  getLocalizedContent,
  type ValdevraLocale,
  type ValdevraThemeTemplateProps,
} from '@cmsvaldevra/sdk';
import {
  navigateWithValdevra,
  useValdevraPathname,
  useValdevraRouter,
  useValdevraSearch,
} from '@/src/core/navigation';
import { matchPluginRoute, parseQueryString } from '@/src/core/routing';
import { cmsRoutes, resolveLegacyRedirect, resolveProjectBackTarget } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { sanitizeHtml, sanitizeMetaText, sanitizeUrl } from '@/src/core/security/sanitizer';
import { activateThemeWithDependencies } from '@/src/core/themeActivation';
import { resolveProjectRequest } from '@valdevra-cms/projects';
import { valdevraCoreTheme } from '@/src/themes/valdevra-core-theme';
import {
  ProjectDashboardButton,
  ThemeProjectProvider,
} from '@/src/themes/shared/projectDashboard';
import {
  canUserAccessProjectDashboard,
  getProjectDashboardRoot,
  resolveThemeProjectHref,
  scopeMenusToProject,
  type ReturnToProjectPluginConfigInput,
} from '@/src/themes/shared/projectDashboardLogic';

export function FrontendRenderer() {
  const pathname = useValdevraPathname() || '/';
  const search = useValdevraSearch();
  const router = useValdevraRouter();
  const { kernel, snapshot } = useValdevraStore();
  const [userLocale, setUserLocale] = useState<ValdevraLocale | null>(null);
  const [activatingPreview, setActivatingPreview] = useState(false);
  const previousPathnameRef = useRef<string | null>(null);

  const queryParams = useMemo<Record<string, string>>(
    () => parseQueryString(search),
    [search]
  );

  const requestedPreviewThemeId = queryParams.previewTheme?.trim() || '';
  const requestedPreviewProjectId = queryParams.previewProject?.trim() || '';
  const previewProjectObj = useMemo(() => {
    if (!requestedPreviewProjectId) return undefined;
    return (snapshot?.projects ?? []).find(
      (p) =>
        p.status !== 'archived' &&
        (p.id === requestedPreviewProjectId || p.slug === requestedPreviewProjectId)
    );
  }, [requestedPreviewProjectId, snapshot?.projects]);

  const routeResolution = useMemo(() => {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : undefined;
    return resolveProjectRequest({
      pathname,
      hostname,
      primaryRootDomain: snapshot?.primaryRootDomain,
      projects: snapshot?.projects ?? [],
      rootProjectId: snapshot?.rootProjectId,
    });
  }, [pathname, snapshot?.primaryRootDomain, snapshot?.projects, snapshot?.rootProjectId]);

  const resolvedProjectId =
    previewProjectObj?.id ?? routeResolution.projectId ?? snapshot?.rootProjectId ?? 'project-default';
  const resolvedProjectPath =
    previewProjectObj
      ? pathname
      : routeResolution.kind === 'path-project'
        ? routeResolution.projectPath
        : pathname;
  const projectBucket = snapshot?.projectData?.[resolvedProjectId];

  const scopedSiteSettings = projectBucket?.siteSettings ?? snapshot?.siteSettings;
  const scopedEntries = projectBucket?.entries ?? snapshot?.entries ?? [];
  const scopedMedia = projectBucket?.media ?? snapshot?.media ?? [];
  const projectMenus = projectBucket?.menus;
  const fallbackMenus = snapshot?.menus;
  const scopedMenus = useMemo(
    () => scopeMenusToProject(projectMenus ?? fallbackMenus ?? [], resolvedProjectId),
    [projectMenus, fallbackMenus, resolvedProjectId]
  );
  const resolvedProject = useMemo(
    () => (snapshot?.projects ?? []).find((p) => p.id === resolvedProjectId),
    [snapshot?.projects, resolvedProjectId]
  );
  const scopedContentTypes = projectBucket?.contentTypes ?? snapshot?.contentTypes ?? [];
  const scopedThemeId = projectBucket?.activeThemeId ?? snapshot?.activeThemeId ?? 'valdevra-core-theme';
  const scopedThemeCustomizers = projectBucket?.themeCustomizers ?? snapshot?.themeCustomizers ?? {};

  useEffect(() => {
    const redirect = resolveLegacyRedirect(pathname, search);
    if (redirect) {
      navigateWithValdevra(redirect, { replace: true });
    }
  }, [pathname, search]);

  const rawLocale: ValdevraLocale = userLocale ?? scopedSiteSettings?.defaultLocale ?? 'en';
  let locale: ValdevraLocale = rawLocale;
  let frontendDir: 'ltr' | 'rtl' = 'ltr';
  try {
    if (kernel?.isCorePluginActive('valdevra-core-i18n-pro')) {
      locale =
        (kernel.hooks.applyFilters('i18n:resolveLocale', rawLocale) as ValdevraLocale) ?? rawLocale;
      const i18nSvc = kernel.getRegisteredService<{ getDirection?: (loc: string) => 'ltr' | 'rtl' }>(
        'core:i18n-matrix'
      );
      if (i18nSvc?.getDirection) {
        frontendDir = i18nSvc.getDirection(locale);
      }
    }
  } catch {
    locale = rawLocale;
    frontendDir = 'ltr';
  }

  useEffect(() => {
    if (!kernel || !snapshot?.booted) return;
    const previousPathname = previousPathnameRef.current;
    previousPathnameRef.current = pathname;
    const referrer =
      previousPathname ?? (typeof document !== 'undefined' ? document.referrer : '');
    void kernel.hooks.doAction('frontend:routeChanged', {
      pathname: resolvedProjectPath,
      projectId: resolvedProjectId,
      referrer,
      previousPathname: previousPathname ?? undefined,
    });
  }, [kernel, pathname, resolvedProjectId, resolvedProjectPath, snapshot?.booted]);

  const matchedEntry = scopedEntries.find(
    (e) => e.slug === resolvedProjectPath && e.status === 'published'
  );

  useEffect(() => {
    if (!kernel || !snapshot || !scopedSiteSettings) return;
    const localizedEntry = matchedEntry ? getLocalizedContent(matchedEntry, locale) : null;
    const baseMeta = {
      title: localizedEntry?.title ?? scopedSiteSettings.siteTitle,
      description:
        (localizedEntry && typeof localizedEntry.fields.excerpt === 'string'
          ? localizedEntry.fields.excerpt
          : scopedSiteSettings.tagline) ?? '',
      tags: [] as { name: string; content: string }[],
    };
    const filtered = kernel.hooks.applyFilters('frontend:renderMeta', baseMeta, {
      entry: matchedEntry,
      pathname: resolvedProjectPath,
      locale,
    });
    if (typeof document !== 'undefined') {
      document.title = sanitizeMetaText(filtered.title);
      const activeNames = new Set(filtered.tags.map((t) => t.name));
      document.querySelectorAll('meta[data-valdevra-meta="true"]').forEach((node) => {
        const tagName = node.getAttribute('name') || node.getAttribute('property');
        if (tagName && tagName !== 'description' && !activeNames.has(tagName)) {
          node.remove();
        }
      });

      const existingMetaTags = Array.from(document.head.querySelectorAll('meta'));
      const findMetaElement = (name: string, isOgProperty: boolean): HTMLMetaElement | null => {
        for (const node of existingMetaTags) {
          if (node.getAttribute('name') === name) return node;
          if (isOgProperty && node.getAttribute('property') === name) return node;
        }
        return null;
      };

      const setMetaTag = (name: string, content: string, managed = false) => {
        const safeName = sanitizeMetaText(name).trim();
        if (!safeName || !content) return;
        const isOgProperty = safeName.startsWith('og:') || safeName.startsWith('article:');
        let el = findMetaElement(safeName, isOgProperty);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute('name', safeName);
          document.head.appendChild(el);
          existingMetaTags.push(el);
        }
        if (isOgProperty) {
          el.setAttribute('property', safeName);
        }
        if (managed) {
          el.setAttribute('data-valdevra-meta', 'true');
        }
        el.setAttribute('content', sanitizeMetaText(content));
      };
      setMetaTag('description', filtered.description, false);
      for (const tag of filtered.tags) {
        setMetaTag(tag.name, tag.content, true);
      }
    }
  }, [kernel, locale, matchedEntry, resolvedProjectPath, scopedSiteSettings, snapshot]);

  if (!kernel || !snapshot || !snapshot.booted) {
    const ssrData = readValdevraSsrData<{
      siteTitle?: string;
      entry?: { title?: string; fields?: { excerpt?: string } };
      homeEntry?: { title?: string };
    }>();
    const ssrHeading = ssrData?.entry?.title ?? ssrData?.homeEntry?.title ?? ssrData?.siteTitle;
    const ssrExcerpt =
      typeof ssrData?.entry?.fields?.excerpt === 'string' ? ssrData.entry.fields.excerpt : null;

    return (
      <div data-valdevra-surface="frontend" data-vwf-renderer="valdevra-ssr-hydrate">
        <ValdevraLoadingPage
          scope={ssrHeading ? 'hydration' : 'frontend'}
          surface="frontend"
          heading={ssrHeading}
          excerpt={ssrExcerpt}
          fullScreen
        />
      </div>
    );
  }

  const previewThemeObj = requestedPreviewThemeId
    ? kernel.getThemeById(requestedPreviewThemeId) ??
      kernel.getCatalogThemeEntry(requestedPreviewThemeId)?.theme
    : undefined;
  const isPreviewMode = Boolean(previewThemeObj);
  const projectThemeObj = kernel.getThemeById(scopedThemeId);
  const activeTheme = previewThemeObj ?? projectThemeObj ?? kernel.getActiveTheme() ?? valdevraCoreTheme;
  const fallbackTheme = kernel.getThemeById('valdevra-core-theme') ?? valdevraCoreTheme;
  const tokenStyles = kernel.getFrontendTokenStyles(activeTheme.manifest.id);
  const customizer = scopedThemeCustomizers[activeTheme.manifest.id] ?? {};
  const isPreviewThemeActive = scopedThemeId === activeTheme.manifest.id;
  const projectDashboardRoot = getProjectDashboardRoot(resolvedProjectId);
  const rawPreviewBackTarget = resolveProjectBackTarget(queryParams.from, resolvedProjectId, {
    label: 'Project Dashboard',
    href: projectDashboardRoot,
  });
  const previewBackTarget = {
    label: rawPreviewBackTarget.label,
    href: resolveThemeProjectHref(resolvedProjectId, rawPreviewBackTarget.href),
  };
  const effectiveSiteSettings = scopedSiteSettings ?? snapshot.siteSettings;

  // Return to Project plugin enforcement & strict RBAC check
  const returnToProjectInstalled =
    snapshot.installedPlugins.includes('valdevra-return-to-project') ||
    (projectBucket?.installedPlugins ?? []).includes('valdevra-return-to-project');
  const returnToProjectActive =
    snapshot.enabledPlugins.includes('valdevra-return-to-project') ||
    (projectBucket?.enabledPlugins ?? []).includes('valdevra-return-to-project');
  const returnToProjectConfig = (
    projectBucket?.pluginSettings?.['valdevra-return-to-project'] ??
    snapshot.pluginSettings?.['valdevra-return-to-project'] ??
    null
  ) as ReturnToProjectPluginConfigInput | null;
  const activeUser = snapshot.users.find((u) => u.id === snapshot.activeUserId);
  const isPlatformSuperAdmin = activeUser?.roleId === 'role-superadmin';
  const hasWriteOrSettingsAccess =
    kernel.can('content:write') ||
    kernel.can('settings:read') ||
    kernel.can('settings:write');
  const canAccessDashboard = canUserAccessProjectDashboard({
    projectId: resolvedProjectId,
    activeUserId: snapshot.activeUserId,
    isPlatformSuperAdmin,
    hasWriteOrSettingsAccess,
    projectMembers: snapshot.projectMembers ?? [],
    requireDashboardPermission: returnToProjectConfig?.requireDashboardPermission ?? true,
  });
  // Enforce on every theme when active, or when migrating legacy sessions saved
  // before valdevra-return-to-project shipped (unless explicitly installed & disabled).
  const enforceTopRightOverlay =
    (returnToProjectActive || !returnToProjectInstalled) &&
    returnToProjectConfig?.enforceTopRight !== false;

  if (effectiveSiteSettings.maintenanceMode) {
    return (
      <ThemeProjectProvider
        projectId={resolvedProjectId}
        projectName={resolvedProject?.name}
        customizer={customizer}
        pluginConfig={returnToProjectActive ? returnToProjectConfig : null}
        canAccessDashboard={canAccessDashboard}
        enforceTopRightOverlay={enforceTopRightOverlay}
        onNavigate={(href) => router.push(resolveThemeProjectHref(resolvedProjectId, href))}
      >
        <div
          data-valdevra-surface="frontend"
          style={{
            ...tokenStyles,
            backgroundColor: 'var(--valdevra-bg)',
            color: 'var(--valdevra-text)',
            fontFamily: 'var(--valdevra-font-body)',
          }}
          className="min-h-screen flex items-center justify-center px-6 py-16"
        >
          <div
            className="max-w-lg w-full border p-8 space-y-4 text-center"
            style={{
              borderColor: 'var(--valdevra-border)',
              backgroundColor: 'var(--valdevra-surface)',
              borderRadius: 'var(--valdevra-radius-card)',
            }}
          >
            <p className="font-mono text-xs uppercase tracking-widest" style={{ color: 'var(--valdevra-accent)' }}>
              Scheduled Maintenance
            </p>
            <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: 'var(--valdevra-font-display)' }}>
              {effectiveSiteSettings.siteTitle}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
              {effectiveSiteSettings.tagline} — Our editorial workspace is currently undergoing scheduled updates and will return shortly.
            </p>
            <div className="pt-2 flex justify-center">
              <ProjectDashboardButton forceVisible />
            </div>
          </div>
        </div>
      </ThemeProjectProvider>
    );
  }

  const matchedPublicPlugin = matchPluginRoute(snapshot.publicRoutes, resolvedProjectPath);
  const pathPrefix =
    routeResolution.kind === 'path-project' && routeResolution.projectSlug
      ? `/${routeResolution.projectSlug}`
      : '';

  const templateProps: ValdevraThemeTemplateProps = {
    theme: activeTheme,
    customizer,
    siteSettings: effectiveSiteSettings,
    menus: scopedMenus,
    entries: scopedEntries,
    entry: matchedEntry,
    contentTypes: scopedContentTypes,
    media: scopedMedia,
    blocks: snapshot.blocks,
    pathname: resolvedProjectPath,
    locale,
    searchQuery: queryParams.q,
    onNavigate: (href) => {
      if (
        href === '/admin' ||
        href.startsWith('/admin/') ||
        href.startsWith('/admin?') ||
        href.startsWith('/admin#')
      ) {
        router.push(resolveThemeProjectHref(resolvedProjectId, href));
        return;
      }
      if (
        previewProjectObj &&
        href.startsWith('/') &&
        !href.startsWith('//')
      ) {
        const hasQuery = href.includes('?');
        const hasPreviewParam = /[?&]previewProject=/.test(href);
        if (!hasPreviewParam) {
          router.push(
            `${href}${hasQuery ? '&' : '?'}previewProject=${encodeURIComponent(previewProjectObj.id)}`
          );
          return;
        }
      }
      if (
        pathPrefix &&
        !previewProjectObj &&
        href.startsWith('/') &&
        !href.startsWith('//') &&
        href !== pathPrefix &&
        !href.startsWith(`${pathPrefix}/`)
      ) {
        router.push(`${pathPrefix}${href === '/' ? '' : href}`);
        return;
      }
      router.push(href);
    },
    onChangeLocale: setUserLocale,
    sanitizeHtml,
    sanitizeUrl,
  };

  const Shell = activeTheme.templates.Shell ?? fallbackTheme.templates.Shell;
  const Home = activeTheme.templates.Home ?? fallbackTheme.templates.Home;
  const Single = activeTheme.templates.Single ?? fallbackTheme.templates.Single;
  const Page = activeTheme.templates.Page ?? fallbackTheme.templates.Page;
  const Archive = activeTheme.templates.Archive ?? fallbackTheme.templates.Archive;
  const SearchView = activeTheme.templates.Search ?? fallbackTheme.templates.Search ?? Archive;
  const NotFound = activeTheme.templates.NotFound ?? fallbackTheme.templates.NotFound;

  let pageNode: React.ReactNode;
  if (matchedPublicPlugin) {
    const { route: publicPluginRoute, params } = matchedPublicPlugin;
    if (publicPluginRoute.permission && !kernel.can(publicPluginRoute.permission)) {
      pageNode = (
        <div className="mx-auto max-w-xl py-16 text-center space-y-2">
          <h1 className="text-2xl font-bold">Access Restricted</h1>
          <p className="text-sm opacity-75">
            This route requires permission <code>{publicPluginRoute.permission}</code>.
          </p>
        </div>
      );
    } else {
      const PluginRouteComp = publicPluginRoute.Component;
      pageNode = (
        <ValdevraErrorBoundary
          key={pathname}
          sourceLabel={`Public Route "${publicPluginRoute.path}"`}
          pluginId={publicPluginRoute.registeredBy}
          onDisablePlugin={(id) => kernel.deactivatePlugin(id)}
          onError={(err) => {
            kernel.metrics.increment('cms.ui.errors');
            const src = publicPluginRoute.registeredBy ?? `public-route:${publicPluginRoute.path}`;
            kernel.addLog('error', src, `Public route "${publicPluginRoute.path}" crashed.`, err.message);
            if (publicPluginRoute.registeredBy) {
              kernel.recordPluginRuntimeError(publicPluginRoute.registeredBy, err.message, err.stack);
            }
          }}
        >
          <PluginRouteComp pathname={resolvedProjectPath} params={params} query={queryParams} />
        </ValdevraErrorBoundary>
      );
    }
  } else if (resolvedProjectPath === '/') {
    pageNode = <Home {...templateProps} />;
  } else if (resolvedProjectPath === '/search') {
    pageNode = <SearchView key={queryParams.q ?? ''} {...templateProps} />;
  } else if (resolvedProjectPath.startsWith('/archive')) {
    pageNode = <Archive {...templateProps} />;
  } else if (matchedEntry) {
    pageNode = matchedEntry.typeId === 'page' ? <Page {...templateProps} /> : <Single {...templateProps} />;
  } else {
    pageNode = <NotFound {...templateProps} />;
  }

  const FallbackShell = fallbackTheme.templates.Shell;

  return (
    <ThemeProjectProvider
      projectId={resolvedProjectId}
      projectName={resolvedProject?.name}
      customizer={customizer}
      pluginConfig={returnToProjectActive ? returnToProjectConfig : null}
      canAccessDashboard={canAccessDashboard}
      enforceTopRightOverlay={enforceTopRightOverlay}
      onNavigate={(href) => router.push(resolveThemeProjectHref(resolvedProjectId, href))}
    >
      <div data-valdevra-surface="frontend" data-vwf-renderer="valdevra-react" dir={frontendDir} style={tokenStyles}>
        <ProjectDashboardButton floating />
        <ValdevraErrorBoundary
          key={`${activeTheme.manifest.id}:${resolvedProjectId}:${resolvedProjectPath}`}
          sourceLabel={`Theme "${activeTheme.manifest.id}"`}
          onError={(err) => {
            kernel.metrics.increment('cms.ui.errors');
            kernel.addLog('error', activeTheme.manifest.id, 'Theme template crashed; falling back.', err.message);
          }}
          fallback={
            <ValdevraErrorBoundary
              sourceLabel="Core Fallback Theme"
              fallback={
                <main className="mx-auto max-w-2xl px-6 py-16 text-center space-y-3">
                  <h1 className="text-2xl font-bold">{effectiveSiteSettings.siteTitle}</h1>
                  <p className="text-sm text-slate-600">{effectiveSiteSettings.tagline}</p>
                  <div className="flex justify-center">
                    <ProjectDashboardButton forceVisible />
                  </div>
                </main>
              }
            >
              <FallbackShell {...templateProps} theme={fallbackTheme}>
                <fallbackTheme.templates.Home {...templateProps} theme={fallbackTheme} />
              </FallbackShell>
            </ValdevraErrorBoundary>
          }
        >
          <Shell {...templateProps}>{pageNode}</Shell>
        </ValdevraErrorBoundary>

      {isPreviewMode ? (
        <div
          role="region"
          aria-label="Theme preview toolbar"
          data-testid="theme-preview-bar"
          className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950/95 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-sm overflow-hidden"
        >
          <div className="min-w-0 max-w-full text-xs">
            <span className="font-semibold text-white">{activeTheme.manifest.name}</span>
            <span className="ml-2 text-slate-300">
              {isPreviewThemeActive ? 'Active theme' : 'Preview mode (not active)'}
            </span>
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {!isPreviewThemeActive && kernel.can('settings:write') ? (
              <button
                type="button"
                disabled={activatingPreview}
                onClick={async () => {
                  setActivatingPreview(true);
                  try {
                    if (resolvedProjectId && resolvedProjectId !== snapshot.rootProjectId) {
                      await activateThemeWithDependencies(kernel, activeTheme.manifest.id, {
                        projectId: resolvedProjectId,
                      });
                    } else {
                      await activateThemeWithDependencies(kernel, activeTheme.manifest.id);
                    }
                  } finally {
                    setActivatingPreview(false);
                  }
                }}
                className="rounded-md bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {activatingPreview ? 'Activating...' : 'Activate Theme'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => navigateWithValdevra(previewBackTarget.href)}
              className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              Back to {previewBackTarget.label}
            </button>
            <button
              type="button"
              onClick={() => {
                if (previewProjectObj) {
                  navigateWithValdevra(
                    `/?previewProject=${encodeURIComponent(previewProjectObj.id)}`,
                    { replace: true }
                  );
                  return;
                }
                navigateWithValdevra(pathPrefix || cmsRoutes.home(), { replace: true });
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
      </div>
    </ThemeProjectProvider>
  );
}
