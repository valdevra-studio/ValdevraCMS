import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { cmsRoutes, resolveBackTarget, resolveLegacyRedirect } from '@/src/core/routes';
import { useValdevraStore } from '@/src/core/store';
import { sanitizeHtml, sanitizeMetaText, sanitizeUrl } from '@/src/core/security/sanitizer';
import { activateThemeWithDependencies } from '@/src/core/themeActivation';
import { valdevraCoreTheme } from '@/src/themes/valdevra-core-theme';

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

  useEffect(() => {
    const redirect = resolveLegacyRedirect(pathname, search);
    if (redirect) {
      navigateWithValdevra(redirect, { replace: true });
    }
  }, [pathname, search]);

  const rawLocale: ValdevraLocale = userLocale ?? snapshot?.siteSettings.defaultLocale ?? 'en';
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
      pathname,
      referrer,
      previousPathname: previousPathname ?? undefined,
    });
  }, [kernel, pathname, snapshot?.booted]);

  const matchedEntry = snapshot?.entries.find(
    (e) => e.slug === pathname && e.status === 'published'
  );

  useEffect(() => {
    if (!kernel || !snapshot) return;
    const localizedEntry = matchedEntry ? getLocalizedContent(matchedEntry, locale) : null;
    const baseMeta = {
      title: localizedEntry?.title ?? snapshot.siteSettings.siteTitle,
      description:
        (localizedEntry && typeof localizedEntry.fields.excerpt === 'string'
          ? localizedEntry.fields.excerpt
          : snapshot.siteSettings.tagline) ?? '',
      tags: [] as { name: string; content: string }[],
    };
    const filtered = kernel.hooks.applyFilters('frontend:renderMeta', baseMeta, {
      entry: matchedEntry,
      pathname,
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
  }, [kernel, locale, matchedEntry, pathname, snapshot]);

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
      <div
        data-valdevra-surface="frontend"
        data-vwf-renderer="valdevra-ssr-hydrate"
        className="min-h-screen bg-stone-50 flex items-center justify-center px-6 text-center text-stone-700"
      >
        <div className="max-w-lg space-y-2">
          {ssrHeading ? (
            <h1 className="text-xl font-semibold text-stone-900">{ssrHeading}</h1>
          ) : null}
          {ssrExcerpt ? <p className="text-sm text-stone-600">{ssrExcerpt}</p> : null}
          <p className="text-xs text-stone-500">
            {ssrHeading ? 'Hydrating Valdevra.js runtime...' : 'Loading Valdevra Site...'}
          </p>
        </div>
      </div>
    );
  }

  const previewThemeObj = requestedPreviewThemeId
    ? kernel.getThemeById(requestedPreviewThemeId) ??
      kernel.getCatalogThemeEntry(requestedPreviewThemeId)?.theme
    : undefined;
  const isPreviewMode = Boolean(previewThemeObj);
  const activeTheme = previewThemeObj ?? kernel.getActiveTheme() ?? valdevraCoreTheme;
  const fallbackTheme = kernel.getThemeById('valdevra-core-theme') ?? valdevraCoreTheme;
  const tokenStyles = kernel.getFrontendTokenStyles(activeTheme.manifest.id);
  const customizer = snapshot.themeCustomizers[activeTheme.manifest.id] ?? {};
  const isPreviewThemeActive = snapshot.activeThemeId === activeTheme.manifest.id;
  const previewBackTarget = resolveBackTarget(queryParams.from, {
    label: 'My Themes',
    href: cmsRoutes.themes(),
  });

  if (snapshot.siteSettings.maintenanceMode) {
    return (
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
            {snapshot.siteSettings.siteTitle}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--valdevra-text-muted)' }}>
            {snapshot.siteSettings.tagline} — Our editorial workspace is currently undergoing scheduled updates and will return shortly.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => router.push('/admin')}
              className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--valdevra-accent)',
                color: 'var(--valdevra-accent-text)',
                borderRadius: 'var(--valdevra-radius-button)',
              }}
            >
              Admin Console
            </button>
          </div>
        </div>
      </div>
    );
  }

  const matchedPublicPlugin = matchPluginRoute(snapshot.publicRoutes, pathname);

  const templateProps: ValdevraThemeTemplateProps = {
    theme: activeTheme,
    customizer,
    siteSettings: snapshot.siteSettings,
    menus: snapshot.menus,
    entries: snapshot.entries,
    entry: matchedEntry,
    contentTypes: snapshot.contentTypes,
    media: snapshot.media,
    blocks: snapshot.blocks,
    pathname,
    locale,
    searchQuery: queryParams.q,
    onNavigate: (href) => {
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
          <PluginRouteComp pathname={pathname} params={params} query={queryParams} />
        </ValdevraErrorBoundary>
      );
    }
  } else if (pathname === '/') {
    pageNode = <Home {...templateProps} />;
  } else if (pathname === '/search') {
    pageNode = <SearchView key={queryParams.q ?? ''} {...templateProps} />;
  } else if (pathname.startsWith('/archive')) {
    pageNode = <Archive {...templateProps} />;
  } else if (matchedEntry) {
    pageNode = matchedEntry.typeId === 'page' ? <Page {...templateProps} /> : <Single {...templateProps} />;
  } else {
    pageNode = <NotFound {...templateProps} />;
  }

  const FallbackShell = fallbackTheme.templates.Shell;

  return (
    <div data-valdevra-surface="frontend" data-vwf-renderer="valdevra-react" dir={frontendDir} style={tokenStyles}>
      <ValdevraErrorBoundary
        key={`${activeTheme.manifest.id}:${pathname}`}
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
                <h1 className="text-2xl font-bold">{snapshot.siteSettings.siteTitle}</h1>
                <p className="text-sm text-slate-600">{snapshot.siteSettings.tagline}</p>
                <button
                  type="button"
                  onClick={() => router.push('/admin')}
                  className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Open Admin Studio
                </button>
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
          className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950/95 px-4 py-2.5 text-white shadow-2xl backdrop-blur-sm"
        >
          <div className="min-w-0 text-xs">
            <span className="font-semibold text-white">{activeTheme.manifest.name}</span>
            <span className="ml-2 text-slate-300">
              {isPreviewThemeActive ? 'Active theme' : 'Preview mode (not active)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isPreviewThemeActive && kernel.can('settings:write') ? (
              <button
                type="button"
                disabled={activatingPreview}
                onClick={async () => {
                  setActivatingPreview(true);
                  try {
                    await activateThemeWithDependencies(kernel, activeTheme.manifest.id);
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
              onClick={() => navigateWithValdevra(cmsRoutes.home(), { replace: true })}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
