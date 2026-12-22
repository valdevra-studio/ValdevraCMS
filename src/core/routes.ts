import { parseQueryString } from './routing';

export const DEVELOPER_API_TABS = [
  'builder',
  'plugin-api',
  'theme-api',
  'structure',
  'sdk-types',
  'validator',
] as const;
export type DeveloperApiTabId = (typeof DEVELOPER_API_TABS)[number];

export const DOCS_CHAPTER_IDS = [
  'all',
  'start',
  'plugin-guide',
  'theme-guide',
  'sdk-api',
  'concepts',
  'security',
  'faq',
] as const;
export type DocsChapterRouteId = (typeof DOCS_CHAPTER_IDS)[number];

export const SYSTEM_SETTINGS_SECTIONS = [
  'general',
  'plugins',
  'api',
  'backup',
] as const;
export type SystemSettingsSectionId = (typeof SYSTEM_SETTINGS_SECTIONS)[number];

export const CATALOG_TABS = [
  'plugins',
  'master-plugins',
  'themes',
  'dashboard-themes',
  'dashboard-plugins',
  'website-widgets',
  'dashboard-widgets',
  'core',
] as const;
export type CatalogTabId = (typeof CATALOG_TABS)[number];

export const EXTENSIONS_TABS = ['plugins', 'themes', 'compliance', 'health'] as const;
export type ExtensionsTabId = (typeof EXTENSIONS_TABS)[number];

export const CORE_PRO_BUILTIN_SECTIONS = [
  'overview',
  'core-catalog',
  'content-engine',
  'admin-governance',
  'plugin-mesh',
  'npm-libraries',
  'observability',
  'security-policy',
  'compatibility',
] as const;
export type CoreProBuiltinSectionId = (typeof CORE_PRO_BUILTIN_SECTIONS)[number];

export type RouteOriginKey =
  | 'dashboard'
  | 'dashboard-theme'
  | 'content'
  | 'themes'
  | 'dashboard-themes'
  | 'plugins'
  | 'catalog-themes'
  | 'catalog-dashboard-themes'
  | 'catalog-dashboard-plugins'
  | 'catalog-website-widgets'
  | 'catalog-dashboard-widgets'
  | 'catalog-plugins'
  | 'catalog-master-plugins'
  | 'catalog-core'
  | 'core'
  | 'settings'
  | 'extensions';

export interface RouteBackTarget {
  label: string;
  href: string;
}

const ORIGIN_BACK_MAP: Record<RouteOriginKey, RouteBackTarget> = {
  dashboard: { label: 'Dashboard', href: '/admin' },
  'dashboard-theme': { label: 'Dashboard Theme', href: '/admin/dashboard-theme' },
  content: { label: 'Content Engine', href: '/admin/content' },
  themes: { label: 'My Themes', href: '/admin/themes' },
  'dashboard-themes': { label: 'Dashboard Themes', href: '/admin/themes/dashboard' },
  plugins: { label: 'My Plugins', href: '/admin/plugins' },
  'catalog-themes': { label: 'Theme Catalog', href: '/admin/catalog/themes' },
  'catalog-dashboard-themes': {
    label: 'Dashboard Theme Catalog',
    href: '/admin/catalog/dashboard-themes',
  },
  'catalog-dashboard-plugins': {
    label: 'Dashboard Plugin Catalog',
    href: '/admin/catalog/dashboard-plugins',
  },
  'catalog-website-widgets': {
    label: 'Website Widgets',
    href: '/admin/catalog/website-widgets',
  },
  'catalog-dashboard-widgets': {
    label: 'Dashboard Widgets',
    href: '/admin/catalog/dashboard-widgets',
  },
  'catalog-plugins': { label: 'Plugin Catalog', href: '/admin/catalog/plugins' },
  'catalog-master-plugins': { label: 'Master Plugins', href: '/admin/catalog/master-plugins' },
  'catalog-core': { label: 'Core Catalog', href: '/admin/catalog/core' },
  core: { label: 'Core Pro', href: '/admin/core' },
  settings: { label: 'Settings', href: '/admin/settings' },
  extensions: { label: 'Extensions', href: '/admin/extensions' },
};

export function resolveBackTarget(
  fromParam: string | undefined,
  fallback: RouteBackTarget
): RouteBackTarget {
  if (fromParam && Object.prototype.hasOwnProperty.call(ORIGIN_BACK_MAP, fromParam)) {
    return ORIGIN_BACK_MAP[fromParam as RouteOriginKey];
  }
  return fallback;
}

function encodeSeg(value: string): string {
  return encodeURIComponent(value.trim());
}

function safeDecodeSeg(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function normalizePathname(pathname: string): string {
  const trimmed = (pathname || '/').trim();
  if (!trimmed || trimmed === '/') return '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withSlash.length > 1 && withSlash.endsWith('/')) {
    return withSlash.replace(/\/+$/, '') || '/';
  }
  return withSlash;
}

export function buildSearchString(
  params: Record<string, string | number | boolean | undefined | null>
): string {
  const sp = new URLSearchParams();
  for (const [key, raw] of Object.entries(params)) {
    if (raw === undefined || raw === null || raw === '') continue;
    sp.set(key, String(raw));
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

function appendQuery(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!params) return path;
  return `${path}${buildSearchString(params)}`;
}

export const cmsRoutes = {
  home: () => '/',
  previewTheme: (themeId: string, options?: { from?: RouteOriginKey }) =>
    appendQuery('/', {
      previewTheme: themeId,
      from: options?.from,
    }),
  admin: () => '/admin',
  content: (filters?: { type?: string; status?: string; q?: string }) =>
    appendQuery('/admin/content', {
      type: filters?.type && filters.type !== 'all' ? filters.type : undefined,
      status: filters?.status && filters.status !== 'all' ? filters.status : undefined,
      q: filters?.q?.trim() || undefined,
    }),
  contentNewType: () => '/admin/content/new-type',
  contentEntry: (entryId: string, options?: { from?: RouteOriginKey }) =>
    appendQuery(`/admin/content/${encodeSeg(entryId)}`, { from: options?.from }),
  media: (filters?: { type?: string; q?: string }) =>
    appendQuery('/admin/media', {
      type: filters?.type && filters.type !== 'all' ? filters.type : undefined,
      q: filters?.q?.trim() || undefined,
    }),
  menus: (menuId?: string) => appendQuery('/admin/menus', { menu: menuId || undefined }),
  themes: () => '/admin/themes',
  dashboardThemes: () => '/admin/themes/dashboard',
  dashboardTheme: (sectionId?: string) =>
    sectionId ? `/admin/dashboard-theme/${encodeSeg(sectionId)}` : '/admin/dashboard-theme',
  dashboardThemeSettings: (
    themeId: string,
    sectionId?: string,
    options?: { from?: RouteOriginKey }
  ) => {
    const base = `/admin/themes/dashboard/${encodeSeg(themeId)}`;
    const path = sectionId ? `${base}/${encodeSeg(sectionId)}` : base;
    return appendQuery(path, { from: options?.from });
  },
  themesInstall: (options?: { from?: RouteOriginKey }) =>
    appendQuery('/admin/themes/install', { from: options?.from }),
  themeSettings: (themeId: string, sectionId?: string, options?: { from?: RouteOriginKey }) => {
    const base = `/admin/themes/${encodeSeg(themeId)}`;
    const path = sectionId ? `${base}/${encodeSeg(sectionId)}` : base;
    return appendQuery(path, { from: options?.from });
  },
  plugins: (filters?: { visibility?: string; status?: string; q?: string }) =>
    appendQuery('/admin/plugins', {
      visibility:
        filters?.visibility && filters.visibility !== 'visible' ? filters.visibility : undefined,
      status: filters?.status && filters.status !== 'all' ? filters.status : undefined,
      q: filters?.q?.trim() || undefined,
    }),
  pluginsInstall: (options?: { from?: RouteOriginKey }) =>
    appendQuery('/admin/plugins/install', { from: options?.from }),
  pluginSettings: (pluginId: string, sectionId?: string, options?: { from?: RouteOriginKey }) => {
    const base = `/admin/plugins/${encodeSeg(pluginId)}`;
    const path = sectionId ? `${base}/${encodeSeg(sectionId)}` : base;
    return appendQuery(path, { from: options?.from });
  },
  catalog: (tab: CatalogTabId = 'plugins', filters?: { category?: string; q?: string }) =>
    appendQuery(`/admin/catalog/${tab}`, {
      category: filters?.category && filters.category !== 'All' ? filters.category : undefined,
      q: filters?.q?.trim() || undefined,
    }),
  catalogPlugin: (pluginId: string, sectionId?: string, options?: { from?: RouteOriginKey }) => {
    const base = `/admin/catalog/plugins/${encodeSeg(pluginId)}`;
    const path = sectionId ? `${base}/${encodeSeg(sectionId)}` : base;
    return appendQuery(path, { from: options?.from });
  },
  catalogTheme: (themeId: string, sectionId?: string, options?: { from?: RouteOriginKey }) => {
    const base = `/admin/catalog/themes/${encodeSeg(themeId)}`;
    const path = sectionId ? `${base}/${encodeSeg(sectionId)}` : base;
    return appendQuery(path, { from: options?.from });
  },
  catalogDashboardTheme: (
    themeId: string,
    sectionId?: string,
    options?: { from?: RouteOriginKey }
  ) => {
    const base = `/admin/catalog/dashboard-themes/${encodeSeg(themeId)}`;
    const path = sectionId ? `${base}/${encodeSeg(sectionId)}` : base;
    return appendQuery(path, { from: options?.from });
  },
  core: (sectionId?: string, options?: { from?: RouteOriginKey }) => {
    const path =
      sectionId && sectionId !== 'overview'
        ? `/admin/core/${encodeSeg(sectionId)}`
        : '/admin/core';
    return appendQuery(path, { from: options?.from });
  },
  api: (tab: DeveloperApiTabId = 'builder') => `/admin/api/${tab}`,
  docs: (chapter?: DocsChapterRouteId) =>
    !chapter || chapter === 'all' ? '/admin/docs' : `/admin/docs/${chapter}`,
  settings: (section?: SystemSettingsSectionId) =>
    !section || section === 'general' ? '/admin/settings' : `/admin/settings/${section}`,
  users: () => '/admin/users',
  extensions: (tab?: ExtensionsTabId) =>
    !tab || tab === 'plugins' ? '/admin/extensions' : `/admin/extensions/${tab}`,
  compliance: () => '/admin/compliance',
  health: () => '/admin/health',
} as const;

export function isValidDeveloperApiTab(value: string | undefined): value is DeveloperApiTabId {
  return Boolean(value && (DEVELOPER_API_TABS as readonly string[]).includes(value));
}

export function isValidDocsChapter(value: string | undefined): value is DocsChapterRouteId {
  return Boolean(value && (DOCS_CHAPTER_IDS as readonly string[]).includes(value));
}

export function isValidSystemSettingsSection(
  value: string | undefined
): value is SystemSettingsSectionId {
  return Boolean(value && (SYSTEM_SETTINGS_SECTIONS as readonly string[]).includes(value));
}

export function isValidCatalogTab(value: string | undefined): value is CatalogTabId {
  return Boolean(value && (CATALOG_TABS as readonly string[]).includes(value));
}

export function isValidExtensionsTab(value: string | undefined): value is ExtensionsTabId {
  return Boolean(value && (EXTENSIONS_TABS as readonly string[]).includes(value));
}

export function isValidCoreProBuiltinSection(
  value: string | undefined
): value is CoreProBuiltinSectionId {
  return Boolean(value && (CORE_PRO_BUILTIN_SECTIONS as readonly string[]).includes(value));
}

/**
 * Resolves any legacy or un-normalized CMS URL to its canonical URL.
 * Returns null if the given pathname + search is already canonical.
 */
export function resolveLegacyRedirect(
  rawPathname: string,
  rawSearch: string,
  options?: { activeThemeId?: string }
): string | null {
  const normPath = normalizePathname(rawPathname);
  const query = parseQueryString(rawSearch);
  const hadTrailingSlash =
    rawPathname.length > 1 && rawPathname.endsWith('/');

  const preserveExtraParams = (dropKeys: string[]) => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(query)) {
      if (!dropKeys.includes(k) && v !== '') {
        next[k] = v;
      }
    }
    return buildSearchString(next);
  };

  // Legacy /admin/editor/:entryId -> /admin/content/:entryId
  if (normPath.startsWith('/admin/editor/')) {
    const rest = normPath.slice('/admin/editor/'.length).split('/')[0];
    if (rest) {
      return `/admin/content/${encodeSeg(safeDecodeSeg(rest))}${preserveExtraParams([])}`;
    }
    return `/admin/content${preserveExtraParams([])}`;
  }

  // Legacy /admin/themes/settings -> /admin/themes/:activeThemeId (or /admin/themes)
  if (normPath === '/admin/themes/settings') {
    const target = options?.activeThemeId
      ? `/admin/themes/${encodeSeg(options.activeThemeId)}`
      : '/admin/themes';
    return `${target}${preserveExtraParams([])}`;
  }

  // Legacy /admin/themes/catalog -> /admin/catalog/themes
  if (normPath === '/admin/themes/catalog') {
    return `/admin/catalog/themes${preserveExtraParams([])}`;
  }

  // Legacy /admin/themes?theme=:id(&section=:sec) -> /admin/themes/:id(/:sec)
  if (normPath === '/admin/themes' && query.theme) {
    const base = `/admin/themes/${encodeSeg(query.theme)}`;
    const path = query.section ? `${base}/${encodeSeg(query.section)}` : base;
    return `${path}${preserveExtraParams(['theme', 'section'])}`;
  }

  // Legacy /admin/plugins/settings -> /admin/plugins
  if (normPath === '/admin/plugins/settings') {
    return `/admin/plugins${preserveExtraParams([])}`;
  }

  // Legacy /admin/plugins/catalog -> /admin/catalog/plugins
  if (normPath === '/admin/plugins/catalog') {
    return `/admin/catalog/plugins${preserveExtraParams([])}`;
  }

  // Legacy /admin/plugins?plugin=:id(&section=:sec) -> /admin/plugins/:id(/:sec)
  if (normPath === '/admin/plugins' && query.plugin) {
    const base = `/admin/plugins/${encodeSeg(query.plugin)}`;
    const path = query.section ? `${base}/${encodeSeg(query.section)}` : base;
    return `${path}${preserveExtraParams(['plugin', 'section'])}`;
  }

  // Legacy /admin/core/catalog -> /admin/catalog/core
  if (normPath === '/admin/core/catalog') {
    return `/admin/catalog/core${preserveExtraParams([])}`;
  }

  // Legacy /admin/catalog or /admin/catalog?tab=:tab -> /admin/catalog/:tab
  if (normPath === '/admin/catalog') {
    const tab: CatalogTabId = isValidCatalogTab(query.tab) ? query.tab : 'plugins';
    return `/admin/catalog/${tab}${preserveExtraParams(['tab'])}`;
  }

  // Legacy /admin/api or /admin/api?tab=:tab -> /admin/api/:tab
  if (normPath === '/admin/api') {
    const tab: DeveloperApiTabId = isValidDeveloperApiTab(query.tab) ? query.tab : 'builder';
    return `/admin/api/${tab}${preserveExtraParams(['tab'])}`;
  }

  // Legacy /admin/core?section=:sec -> /admin/core/:sec
  if (normPath === '/admin/core' && query.section) {
    const sec = query.section;
    const target = sec === 'overview' ? '/admin/core' : `/admin/core/${encodeSeg(sec)}`;
    return `${target}${preserveExtraParams(['section'])}`;
  }

  // Trailing slash cleanup across admin & storefront routes
  if (hadTrailingSlash) {
    return `${normPath}${rawSearch || ''}`;
  }

  return null;
}

export type ParsedAdminRoute =
  | { kind: 'dashboard' }
  | { kind: 'dashboard-theme'; sectionId?: string }
  | { kind: 'content' }
  | { kind: 'content-new-type' }
  | { kind: 'content-entry'; entryId: string }
  | { kind: 'media' }
  | { kind: 'menus' }
  | { kind: 'themes' }
  | { kind: 'dashboard-themes' }
  | { kind: 'dashboard-theme-settings'; themeId: string; sectionId?: string }
  | { kind: 'themes-install' }
  | { kind: 'theme-settings'; themeId: string; sectionId?: string }
  | { kind: 'plugins' }
  | { kind: 'plugins-install' }
  | { kind: 'plugin-settings'; pluginId: string; sectionId?: string }
  | { kind: 'catalog'; tab: CatalogTabId }
  | { kind: 'catalog-plugin'; pluginId: string; sectionId?: string }
  | { kind: 'catalog-theme'; themeId: string; sectionId?: string }
  | { kind: 'catalog-dashboard-theme'; themeId: string; sectionId?: string }
  | { kind: 'core'; sectionId: string }
  | { kind: 'api'; tab: DeveloperApiTabId }
  | { kind: 'docs'; chapter: DocsChapterRouteId }
  | { kind: 'settings'; section: SystemSettingsSectionId }
  | { kind: 'users' }
  | { kind: 'extensions'; tab: ExtensionsTabId }
  | { kind: 'compliance' }
  | { kind: 'health' }
  | { kind: 'not-found' };

export function parseAdminRoute(rawPathname: string): ParsedAdminRoute {
  const pathname = normalizePathname(rawPathname);
  if (pathname === '/admin') return { kind: 'dashboard' };

  const segments = pathname.slice('/admin/'.length).split('/').filter(Boolean).map(safeDecodeSeg);
  const [first, second, third] = segments;

  if (!first) return { kind: 'dashboard' };

  if (first === 'dashboard-theme') {
    if (segments.length <= 2) {
      return { kind: 'dashboard-theme', sectionId: second || undefined };
    }
    return { kind: 'not-found' };
  }

  if (first === 'content') {
    if (!second) return { kind: 'content' };
    if (second === 'new-type' && !third) return { kind: 'content-new-type' };
    return { kind: 'content-entry', entryId: second };
  }

  if (first === 'media' && segments.length === 1) return { kind: 'media' };
  if (first === 'menus' && segments.length === 1) return { kind: 'menus' };
  if (first === 'users' && segments.length === 1) return { kind: 'users' };
  if (first === 'compliance' && segments.length === 1) return { kind: 'compliance' };
  if (first === 'health' && segments.length === 1) return { kind: 'health' };

  if (first === 'themes') {
    if (!second) return { kind: 'themes' };
    if (second === 'dashboard') {
      if (!third) return { kind: 'dashboard-themes' };
      if (segments.length <= 4) {
        return {
          kind: 'dashboard-theme-settings',
          themeId: third,
          sectionId: segments[3] || undefined,
        };
      }
      return { kind: 'not-found' };
    }
    if (second === 'install' && !third) return { kind: 'themes-install' };
    if (segments.length <= 3) {
      return {
        kind: 'theme-settings',
        themeId: second,
        sectionId: third || undefined,
      };
    }
    return { kind: 'not-found' };
  }

  if (first === 'plugins') {
    if (!second) return { kind: 'plugins' };
    if (second === 'install' && !third) return { kind: 'plugins-install' };
    if (segments.length <= 3) {
      return {
        kind: 'plugin-settings',
        pluginId: second,
        sectionId: third || undefined,
      };
    }
    return { kind: 'not-found' };
  }

  if (first === 'catalog') {
    if (!second) return { kind: 'catalog', tab: 'plugins' };
    if (second === 'core' && segments.length === 2) return { kind: 'catalog', tab: 'core' };
    if (second === 'master-plugins' && segments.length === 2) {
      return { kind: 'catalog', tab: 'master-plugins' };
    }
    if (second === 'dashboard-plugins' && segments.length === 2) {
      return { kind: 'catalog', tab: 'dashboard-plugins' };
    }
    if (second === 'website-widgets' && segments.length === 2) {
      return { kind: 'catalog', tab: 'website-widgets' };
    }
    if (second === 'dashboard-widgets' && segments.length === 2) {
      return { kind: 'catalog', tab: 'dashboard-widgets' };
    }
    if (second === 'dashboard-themes') {
      if (!third) return { kind: 'catalog', tab: 'dashboard-themes' };
      return {
        kind: 'catalog-dashboard-theme',
        themeId: third,
        sectionId: segments[3] || undefined,
      };
    }
    if (second === 'plugins') {
      if (!third) return { kind: 'catalog', tab: 'plugins' };
      return {
        kind: 'catalog-plugin',
        pluginId: third,
        sectionId: segments[3] || undefined,
      };
    }
    if (second === 'themes') {
      if (!third) return { kind: 'catalog', tab: 'themes' };
      return {
        kind: 'catalog-theme',
        themeId: third,
        sectionId: segments[3] || undefined,
      };
    }
    return { kind: 'not-found' };
  }

  if (first === 'core') {
    if (!second) return { kind: 'core', sectionId: 'overview' };
    if (segments.length === 2) return { kind: 'core', sectionId: second };
    return { kind: 'not-found' };
  }

  if (first === 'api') {
    if (!second) return { kind: 'api', tab: 'builder' };
    if (segments.length === 2 && isValidDeveloperApiTab(second)) {
      return { kind: 'api', tab: second };
    }
    return { kind: 'not-found' };
  }

  if (first === 'docs') {
    if (!second) return { kind: 'docs', chapter: 'all' };
    if (segments.length === 2 && isValidDocsChapter(second)) {
      return { kind: 'docs', chapter: second };
    }
    return { kind: 'not-found' };
  }

  if (first === 'settings') {
    if (!second) return { kind: 'settings', section: 'general' };
    if (segments.length === 2 && isValidSystemSettingsSection(second)) {
      return { kind: 'settings', section: second };
    }
    return { kind: 'not-found' };
  }

  if (first === 'extensions') {
    if (!second) return { kind: 'extensions', tab: 'plugins' };
    if (segments.length === 2 && isValidExtensionsTab(second)) {
      return { kind: 'extensions', tab: second };
    }
    return { kind: 'not-found' };
  }

  return { kind: 'not-found' };
}

export function formatAdminDocumentTitle(breadcrumb: string): string {
  const clean = breadcrumb
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
    .reverse()
    .join(' · ');
  return clean ? `${clean} — ValdevraCMS Admin` : 'ValdevraCMS Admin';
}
