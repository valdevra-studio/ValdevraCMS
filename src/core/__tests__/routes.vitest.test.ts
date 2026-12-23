import { describe, expect, it } from 'vitest';
import {
  cmsRoutes,
  formatAdminDocumentTitle,
  normalizePathname,
  parseAdminRoute,
  resolveBackTarget,
  resolveLegacyRedirect,
  resolveProjectBackTarget,
  resolveProjectPreviewHref,
} from '../routes';
import { isProtectedCoreAdminRoute } from '../pluginGuard';

describe('canonical CMS routes', () => {
  it('builds canonical paths and omits default or empty filters', () => {
    expect(cmsRoutes.home()).toBe('/');
    expect(cmsRoutes.previewTheme('valdevra-store-pro')).toBe('/?previewTheme=valdevra-store-pro');
    expect(cmsRoutes.previewTheme('valdevra-store-pro', { from: 'themes' })).toBe(
      '/?previewTheme=valdevra-store-pro&from=themes'
    );
    expect(cmsRoutes.admin()).toBe('/admin');
    expect(cmsRoutes.content()).toBe('/admin/content');
    expect(cmsRoutes.content({ type: 'all', status: 'all', q: '  ' })).toBe('/admin/content');
    expect(cmsRoutes.content({ type: 'article', status: 'published', q: 'swiss' })).toBe(
      '/admin/content?type=article&status=published&q=swiss'
    );
    expect(cmsRoutes.contentNewType()).toBe('/admin/content/new-type');
    expect(cmsRoutes.contentEntry('entry 1', { from: 'dashboard' })).toBe(
      '/admin/content/entry%201?from=dashboard'
    );

    expect(cmsRoutes.themes()).toBe('/admin/themes');
    expect(cmsRoutes.themesInstall({ from: 'themes' })).toBe('/admin/themes/install?from=themes');
    expect(cmsRoutes.themeSettings('valdevra-store-pro', 'plugins')).toBe(
      '/admin/themes/valdevra-store-pro/plugins'
    );
    expect(
      cmsRoutes.themeSettings('valdevra-cine-review', undefined, { from: 'catalog-themes' })
    ).toBe('/admin/themes/valdevra-cine-review?from=catalog-themes');

    expect(cmsRoutes.plugins()).toBe('/admin/plugins');
    expect(cmsRoutes.plugins({ visibility: 'visible', status: 'all', q: '' })).toBe(
      '/admin/plugins'
    );
    expect(cmsRoutes.plugins({ visibility: 'hidden', status: 'active', q: 'seo' })).toBe(
      '/admin/plugins?visibility=hidden&status=active&q=seo'
    );
    expect(cmsRoutes.pluginsInstall()).toBe('/admin/plugins/install');
    expect(cmsRoutes.pluginSettings('valdevra-seo-pro', 'advanced')).toBe(
      '/admin/plugins/valdevra-seo-pro/advanced'
    );

    expect(cmsRoutes.catalog('themes')).toBe('/admin/catalog/themes');
    expect(cmsRoutes.catalog('plugins', { category: 'All', q: '' })).toBe('/admin/catalog/plugins');
    expect(cmsRoutes.catalog('plugins', { category: 'SEO', q: 'meta' })).toBe(
      '/admin/catalog/plugins?category=SEO&q=meta'
    );
    expect(cmsRoutes.catalogTheme('valdevra-store-pro', 'presets')).toBe(
      '/admin/catalog/themes/valdevra-store-pro/presets'
    );
    expect(cmsRoutes.catalogPlugin('valdevra-seo-pro')).toBe(
      '/admin/catalog/plugins/valdevra-seo-pro'
    );

    expect(cmsRoutes.core()).toBe('/admin/core');
    expect(cmsRoutes.core('overview')).toBe('/admin/core');
    expect(cmsRoutes.core('security-policy')).toBe('/admin/core/security-policy');
    expect(cmsRoutes.api('validator')).toBe('/admin/api/validator');
    expect(cmsRoutes.docs('all')).toBe('/admin/docs');
    expect(cmsRoutes.docs('theme-guide')).toBe('/admin/docs/theme-guide');
    expect(cmsRoutes.settings('general')).toBe('/admin/settings');
    expect(cmsRoutes.settings('backup')).toBe('/admin/settings/backup');
    expect(cmsRoutes.extensions('plugins')).toBe('/admin/extensions');
    expect(cmsRoutes.extensions('health')).toBe('/admin/extensions/health');
  });

  it('parses static routes before dynamic :id segments', () => {
    expect(parseAdminRoute('/admin')).toEqual({ kind: 'dashboard' });
    expect(parseAdminRoute('/admin/content/new-type')).toEqual({ kind: 'content-new-type' });
    expect(parseAdminRoute('/admin/content/post-42')).toEqual({
      kind: 'content-entry',
      entryId: 'post-42',
    });

    expect(parseAdminRoute('/admin/themes/install')).toEqual({ kind: 'themes-install' });
    expect(parseAdminRoute('/admin/themes/valdevra-store-pro')).toEqual({
      kind: 'theme-settings',
      themeId: 'valdevra-store-pro',
      sectionId: undefined,
    });
    expect(parseAdminRoute('/admin/themes/valdevra-store-pro/linked-plugins')).toEqual({
      kind: 'theme-settings',
      themeId: 'valdevra-store-pro',
      sectionId: 'linked-plugins',
    });

    expect(parseAdminRoute('/admin/plugins/install')).toEqual({ kind: 'plugins-install' });
    expect(parseAdminRoute('/admin/plugins/valdevra-seo-pro/general')).toEqual({
      kind: 'plugin-settings',
      pluginId: 'valdevra-seo-pro',
      sectionId: 'general',
    });

    expect(parseAdminRoute('/admin/catalog/plugins')).toEqual({ kind: 'catalog', tab: 'plugins' });
    expect(parseAdminRoute('/admin/catalog/themes')).toEqual({ kind: 'catalog', tab: 'themes' });
    expect(parseAdminRoute('/admin/catalog/core')).toEqual({ kind: 'catalog', tab: 'core' });
    expect(parseAdminRoute('/admin/catalog/themes/my-theme/layout')).toEqual({
      kind: 'catalog-theme',
      themeId: 'my-theme',
      sectionId: 'layout',
    });
    expect(parseAdminRoute('/admin/catalog/plugins/my-plugin')).toEqual({
      kind: 'catalog-plugin',
      pluginId: 'my-plugin',
      sectionId: undefined,
    });

    expect(parseAdminRoute('/admin/core')).toEqual({ kind: 'core', sectionId: 'overview' });
    expect(parseAdminRoute('/admin/core/observability')).toEqual({
      kind: 'core',
      sectionId: 'observability',
    });
    expect(parseAdminRoute('/admin/api/theme-api')).toEqual({ kind: 'api', tab: 'theme-api' });
    expect(parseAdminRoute('/admin/api/unknown')).toEqual({ kind: 'not-found' });
    expect(parseAdminRoute('/admin/docs/sdk-api')).toEqual({ kind: 'docs', chapter: 'sdk-api' });
    expect(parseAdminRoute('/admin/settings/api')).toEqual({ kind: 'settings', section: 'api' });
    expect(parseAdminRoute('/admin/extensions/compliance')).toEqual({
      kind: 'extensions',
      tab: 'compliance',
    });
    expect(parseAdminRoute('/admin/nonexistent/deep/path')).toEqual({ kind: 'not-found' });
  });

  it('redirects legacy aliases, strips trailing slashes, and preserves extra query params', () => {
    expect(resolveLegacyRedirect('/admin/themes', '')).toBeNull();
    expect(resolveLegacyRedirect('/admin/themes/valdevra-core-theme', '')).toBeNull();
    expect(resolveLegacyRedirect('/', '')).toBeNull();

    expect(resolveLegacyRedirect('/admin/editor/entry-9', '?safeMode=true')).toBe(
      '/admin/content/entry-9?safeMode=true'
    );
    expect(
      resolveLegacyRedirect('/admin/themes/settings', '?from=dashboard', {
        activeThemeId: 'valdevra-store-pro',
      })
    ).toBe('/admin/themes/valdevra-store-pro?from=dashboard');
    expect(resolveLegacyRedirect('/admin/themes/catalog', '')).toBe('/admin/catalog/themes');
    expect(
      resolveLegacyRedirect(
        '/admin/themes',
        '?theme=valdevra-store-pro&section=plugins&safeMode=true'
      )
    ).toBe('/admin/themes/valdevra-store-pro/plugins?safeMode=true');

    expect(resolveLegacyRedirect('/admin/plugins/settings', '')).toBe('/admin/plugins');
    expect(resolveLegacyRedirect('/admin/plugins/catalog', '')).toBe('/admin/catalog/plugins');
    expect(
      resolveLegacyRedirect('/admin/plugins', '?plugin=valdevra-seo-pro&from=themes')
    ).toBe('/admin/plugins/valdevra-seo-pro?from=themes');

    expect(resolveLegacyRedirect('/admin/core/catalog', '')).toBe('/admin/catalog/core');
    expect(resolveLegacyRedirect('/admin/catalog', '?tab=themes&q=store')).toBe(
      '/admin/catalog/themes?q=store'
    );
    expect(resolveLegacyRedirect('/admin/api', '?tab=validator')).toBe('/admin/api/validator');
    expect(resolveLegacyRedirect('/admin/core', '?section=plugin-mesh')).toBe(
      '/admin/core/plugin-mesh'
    );
    expect(resolveLegacyRedirect('/admin/core', '?section=overview')).toBe('/admin/core');

    expect(resolveLegacyRedirect('/admin/themes/', '?safeMode=true')).toBe(
      '/admin/themes?safeMode=true'
    );
    expect(resolveLegacyRedirect('/about/', '?ref=nav')).toBe('/about?ref=nav');
    expect(normalizePathname('about/')).toBe('/about');
  });

  it('resolves safe back targets and formats document titles', () => {
    const fallback = { label: 'My Themes', href: '/admin/themes' };
    expect(resolveBackTarget('catalog-themes', fallback)).toEqual({
      label: 'Theme Catalog',
      href: '/admin/catalog/themes',
    });
    expect(resolveBackTarget('unknown-origin', fallback)).toEqual(fallback);
    expect(resolveBackTarget(undefined, fallback)).toEqual(fallback);

    expect(formatAdminDocumentTitle('Themes / Store Pro / plugins')).toBe(
      'plugins · Store Pro · Themes — ValdevraCMS Admin'
    );
    expect(formatAdminDocumentTitle('')).toBe('ValdevraCMS Admin');
  });

  it('protects all canonical nested admin prefixes from plugin shadowing', () => {
    expect(isProtectedCoreAdminRoute('/admin/themes/valdevra-store-pro/plugins')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/plugins/valdevra-seo-pro')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/catalog/themes/my-theme')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/content/new-type')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/core/security-policy')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/api/validator')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/settings/backup')).toBe(true);
    expect(isProtectedCoreAdminRoute('/admin/custom-plugin-tool')).toBe(false);
  });

  it('preserves project context in back targets and preview links', () => {
    const fallback = { label: 'Project Themes', href: '/admin/projects/proj-blog/themes' };
    expect(resolveProjectBackTarget('themes', 'proj-blog', fallback)).toEqual({
      label: 'Project Themes',
      href: '/admin/projects/proj-blog/themes',
    });
    expect(resolveProjectBackTarget('catalog-themes', 'proj-blog', fallback)).toEqual({
      label: 'Theme Catalog',
      href: '/admin/projects/proj-blog/catalog/themes',
    });
    expect(resolveProjectBackTarget('plugins', 'proj-blog', fallback)).toEqual({
      label: 'Project Plugins',
      href: '/admin/projects/proj-blog/plugins',
    });
    expect(resolveProjectBackTarget('themes', null, { label: 'My Themes', href: '/admin/themes' })).toEqual({
      label: 'My Themes',
      href: '/admin/themes',
    });

    expect(
      resolveProjectPreviewHref({ id: 'project-default', slug: 'default-project', isRootProject: true })
    ).toBe('/');
    expect(
      resolveProjectPreviewHref(
        { id: 'proj-docs', slug: 'docs', isRootProject: false, domainStrategy: 'path' },
        { previewTheme: 'valdevra-store-pro', from: 'themes', fromProjectId: 'proj-docs' }
      )
    ).toBe('/docs?previewTheme=valdevra-store-pro&from=themes&fromProjectId=proj-docs');
    expect(
      resolveProjectPreviewHref(
        { id: 'proj-custom', slug: 'shop', isRootProject: false, domainStrategy: 'custom' },
        { previewTheme: 'valdevra-store-pro', from: 'catalog-themes', fromProjectId: 'proj-custom' }
      )
    ).toBe('/?previewProject=proj-custom&previewTheme=valdevra-store-pro&from=catalog-themes&fromProjectId=proj-custom');
  });
});
