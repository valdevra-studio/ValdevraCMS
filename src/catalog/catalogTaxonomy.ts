import type { CatalogTabId } from '@/src/core/routes';

export type CatalogPrimarySection =
  | 'all'
  | 'plugins'
  | 'themes'
  | 'master-plugins'
  | 'framework-packages'
  | 'widgets'
  | 'core';

export type CatalogThemeSurface = 'all' | 'website' | 'app' | 'dashboard';
export type CatalogPluginSurface = 'all' | 'site-app' | 'dashboard';
export type CatalogWidgetSurface = 'all' | 'website' | 'dashboard';
export type CatalogAllFilter =
  | 'all'
  | 'plugins'
  | 'themes'
  | 'master'
  | 'framework-packages'
  | 'widgets'
  | 'core';

/**
 * Frontend themes that deliver full interactive application / workspace experiences
 * rather than purely content or storefront websites.
 */
const APP_THEME_IDS: ReadonlySet<string> = new Set([
  'valdevra-social-network',
  'valdevra-ai-software-engineering-theme',
]);

const APP_THEME_TAGS: ReadonlySet<string> = new Set([
  'app',
  'web-app',
  'ide',
  'project-studio',
  'workspace-app',
]);

export function getCatalogThemeSurface(entry: {
  id: string;
  tags?: readonly string[];
}): 'website' | 'app' {
  if (APP_THEME_IDS.has(entry.id)) return 'app';
  if (entry.tags?.some((tag) => APP_THEME_TAGS.has(tag.toLowerCase()))) return 'app';
  return 'website';
}

export function getCatalogThemeSurfaceLabel(surface: 'website' | 'app' | 'dashboard'): string {
  if (surface === 'app') return 'App';
  if (surface === 'dashboard') return 'Dashboard';
  return 'Website';
}

export function resolveCatalogPrimarySection(tab: CatalogTabId): {
  section: CatalogPrimarySection;
  defaultThemeSurface: CatalogThemeSurface;
  defaultPluginSurface: CatalogPluginSurface;
  defaultWidgetSurface: CatalogWidgetSurface;
} {
  switch (tab) {
    case 'all':
      return {
        section: 'all',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'dashboard-themes':
      return {
        section: 'themes',
        defaultThemeSurface: 'dashboard',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'themes':
      return {
        section: 'themes',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'dashboard-plugins':
      return {
        section: 'plugins',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'dashboard',
        defaultWidgetSurface: 'all',
      };
    case 'plugins':
      return {
        section: 'plugins',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'master-plugins':
      return {
        section: 'master-plugins',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'framework-packages':
      return {
        section: 'framework-packages',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'website-widgets':
      return {
        section: 'widgets',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'website',
      };
    case 'dashboard-widgets':
      return {
        section: 'widgets',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'dashboard',
      };
    case 'widgets':
      return {
        section: 'widgets',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
    case 'core':
      return {
        section: 'core',
        defaultThemeSurface: 'all',
        defaultPluginSurface: 'all',
        defaultWidgetSurface: 'all',
      };
  }
}

export function isValidThemeSurface(val: string | undefined): val is CatalogThemeSurface {
  return val === 'all' || val === 'website' || val === 'app' || val === 'dashboard';
}

export function isValidPluginSurface(val: string | undefined): val is CatalogPluginSurface {
  return val === 'all' || val === 'site-app' || val === 'dashboard';
}

export function isValidWidgetSurface(val: string | undefined): val is CatalogWidgetSurface {
  return val === 'all' || val === 'website' || val === 'dashboard';
}

export function isValidAllFilter(val: string | undefined): val is CatalogAllFilter {
  return (
    val === 'all' ||
    val === 'plugins' ||
    val === 'themes' ||
    val === 'master' ||
    val === 'framework-packages' ||
    val === 'widgets' ||
    val === 'core'
  );
}
