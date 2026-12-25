import { describe, expect, it } from 'vitest';
import {
  getCatalogThemeSurface,
  getCatalogThemeSurfaceLabel,
  resolveCatalogPrimarySection,
} from '@/src/catalog/catalogTaxonomy';
import { THEME_CATALOG_DATABASE } from '@/src/catalog/themesCatalog';
import { parseAdminRoute } from '@/src/core/routes';

describe('Catalog Taxonomy & Unified Navigation', () => {
  it('classifies frontend themes accurately into Website and App surfaces', () => {
    const appThemes = THEME_CATALOG_DATABASE.filter((t) => getCatalogThemeSurface(t) === 'app').map(
      (t) => t.id
    );
    const websiteThemes = THEME_CATALOG_DATABASE.filter(
      (t) => getCatalogThemeSurface(t) === 'website'
    ).map((t) => t.id);

    expect(appThemes).toContain('valdevra-social-network');
    expect(appThemes).toContain('valdevra-ai-software-engineering-theme');
    expect(websiteThemes).toContain('valdevra-core-theme');
    expect(websiteThemes).toContain('valdevra-store-pro');
    expect(appThemes.length + websiteThemes.length).toBe(THEME_CATALOG_DATABASE.length);
    expect(getCatalogThemeSurfaceLabel('website')).toBe('Website');
    expect(getCatalogThemeSurfaceLabel('app')).toBe('App');
    expect(getCatalogThemeSurfaceLabel('dashboard')).toBe('Dashboard');
  });

  it('maps new and legacy catalog routes to unified top-level sections and inner surfaces', () => {
    expect(parseAdminRoute('/admin/catalog/all')).toEqual({ kind: 'catalog', tab: 'all' });
    expect(parseAdminRoute('/admin/catalog/widgets')).toEqual({ kind: 'catalog', tab: 'widgets' });

    expect(resolveCatalogPrimarySection('all').section).toBe('all');
    expect(resolveCatalogPrimarySection('themes')).toMatchObject({
      section: 'themes',
      defaultThemeSurface: 'all',
    });
    expect(resolveCatalogPrimarySection('dashboard-themes')).toMatchObject({
      section: 'themes',
      defaultThemeSurface: 'dashboard',
    });
    expect(resolveCatalogPrimarySection('dashboard-plugins')).toMatchObject({
      section: 'plugins',
      defaultPluginSurface: 'dashboard',
    });
    expect(resolveCatalogPrimarySection('website-widgets')).toMatchObject({
      section: 'widgets',
      defaultWidgetSurface: 'website',
    });
    expect(resolveCatalogPrimarySection('dashboard-widgets')).toMatchObject({
      section: 'widgets',
      defaultWidgetSurface: 'dashboard',
    });
    expect(resolveCatalogPrimarySection('master-plugins').section).toBe('master-plugins');
    expect(resolveCatalogPrimarySection('core').section).toBe('core');
  });
});
