/**
 * Pure, deterministic helpers for project-scoped dashboard redirects and
 * unified "Project Dashboard" button settings across all Valdevra themes.
 */

export const PROJECT_DASHBOARD_SETTINGS_KEY = '__projectDashboard' as const;

export type ThemeDashboardTargetSection =
  | 'overview'
  | 'content'
  | 'themes'
  | 'plugins'
  | 'settings';

export type ThemeDashboardButtonVariant = 'outline' | 'solid' | 'subtle';

export interface ThemeProjectDashboardSettings {
  enabled: boolean;
  label: string;
  targetSection: ThemeDashboardTargetSection;
  showProjectName: boolean;
  variant: ThemeDashboardButtonVariant;
}

export const DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS: ThemeProjectDashboardSettings = {
  enabled: true,
  label: 'Project Dashboard',
  targetSection: 'overview',
  showProjectName: false,
  variant: 'outline',
};

const VALID_TARGET_SECTIONS = new Set<ThemeDashboardTargetSection>([
  'overview',
  'content',
  'themes',
  'plugins',
  'settings',
]);

const VALID_VARIANTS = new Set<ThemeDashboardButtonVariant>(['outline', 'solid', 'subtle']);

function encodeProjectSegment(projectId: string): string {
  const cleaned = (projectId || '').trim() || 'project-default';
  return encodeURIComponent(cleaned);
}

/**
 * Resolves the safe, canonical project dashboard root path for a theme.
 */
export function getProjectDashboardRoot(projectId: string | undefined | null): string {
  return `/admin/projects/${encodeProjectSegment(projectId ?? '')}`;
}

/**
 * Rewrites ANY `/admin` path (including Studio root `/admin`, global routes
 * like `/admin/content`, or cross-project URLs `/admin/projects/:other/...`)
 * strictly into the specified owning project `/admin/projects/:projectId/...`.
 *
 * Non-admin paths are returned unchanged.
 */
export function resolveThemeProjectHref(
  projectId: string | undefined | null,
  rawHref?: string | null
): string {
  const projectRoot = getProjectDashboardRoot(projectId);
  const trimmed = (rawHref ?? '').trim();
  if (!trimmed || trimmed === '/admin' || trimmed === '/admin/') {
    return projectRoot;
  }

  // Only rewrite /admin routes; leave public/external URLs alone
  if (!trimmed.startsWith('/admin')) {
    return trimmed;
  }

  const qIndex = trimmed.indexOf('?');
  const hIndex = trimmed.indexOf('#');
  let splitAt = trimmed.length;
  if (qIndex >= 0 && qIndex < splitAt) splitAt = qIndex;
  if (hIndex >= 0 && hIndex < splitAt) splitAt = hIndex;

  const pathPart = trimmed.slice(0, splitAt).replace(/\/+$/, '') || '/admin';
  const suffix = trimmed.slice(splitAt);

  if (pathPart === '/admin') {
    return `${projectRoot}${suffix}`;
  }

  const rest = pathPart.slice('/admin/'.length);

  // If URL already targets /admin/projects/:someId(/...), force it back to THIS projectId
  if (rest === 'projects' || rest === 'projects/new') {
    return `${projectRoot}${suffix}`;
  }
  if (rest.startsWith('projects/')) {
    const segs = rest.slice('projects/'.length).split('/').filter(Boolean);
    const tail = segs.slice(1).join('/');
    return `${tail ? `${projectRoot}/${tail}` : projectRoot}${suffix}`;
  }

  // Map known global admin sections cleanly to their project-scoped equivalents
  if (
    rest === 'content' ||
    rest.startsWith('content/') ||
    rest === 'media' ||
    rest === 'menus' ||
    rest === 'themes' ||
    rest.startsWith('themes/') ||
    rest === 'dashboard-themes' ||
    rest.startsWith('dashboard-themes/') ||
    rest === 'dashboard-theme' ||
    rest.startsWith('dashboard-theme/') ||
    rest === 'plugins' ||
    rest.startsWith('plugins/') ||
    rest === 'catalog' ||
    rest.startsWith('catalog/') ||
    rest === 'core' ||
    rest.startsWith('core/') ||
    rest === 'api' ||
    rest.startsWith('api/') ||
    rest === 'databases' ||
    rest === 'settings' ||
    rest.startsWith('settings/') ||
    rest === 'users' ||
    rest === 'domains' ||
    rest === 'dns' ||
    rest === 'deployments' ||
    rest === 'environments' ||
    rest === 'backups' ||
    rest === 'monitoring' ||
    rest.startsWith('ext/')
  ) {
    if (rest.startsWith('settings/')) {
      return `${projectRoot}/settings${suffix}`;
    }
    return `${projectRoot}/${rest}${suffix}`;
  }

  // Known plugin console shorthand route -> keep inside this project
  if (rest === 'social-master' || rest.startsWith('social-master/')) {
    return `${projectRoot}/plugins/valdevra-social-master${suffix}`;
  }

  // Never fall back to Studio root or another project
  return `${projectRoot}${suffix}`;
}

/**
 * Extracts validated per-theme Project Dashboard redirect settings from a
 * theme customizer map, always defaulting strictly to the owning project overview.
 */
export function resolveThemeProjectDashboardSettings(
  customizer?: Record<string, unknown> | null
): ThemeProjectDashboardSettings {
  const raw =
    customizer &&
    typeof customizer[PROJECT_DASHBOARD_SETTINGS_KEY] === 'object' &&
    customizer[PROJECT_DASHBOARD_SETTINGS_KEY] !== null
      ? (customizer[PROJECT_DASHBOARD_SETTINGS_KEY] as Record<string, unknown>)
      : {};

  const enabled =
    typeof raw.enabled === 'boolean'
      ? raw.enabled
      : DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS.enabled;

  const label =
    typeof raw.label === 'string' && raw.label.trim().length > 0
      ? raw.label.trim().slice(0, 36)
      : DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS.label;

  const targetSection =
    typeof raw.targetSection === 'string' &&
    VALID_TARGET_SECTIONS.has(raw.targetSection as ThemeDashboardTargetSection)
      ? (raw.targetSection as ThemeDashboardTargetSection)
      : DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS.targetSection;

  const showProjectName =
    typeof raw.showProjectName === 'boolean'
      ? raw.showProjectName
      : DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS.showProjectName;

  const variant =
    typeof raw.variant === 'string' && VALID_VARIANTS.has(raw.variant as ThemeDashboardButtonVariant)
      ? (raw.variant as ThemeDashboardButtonVariant)
      : DEFAULT_THEME_PROJECT_DASHBOARD_SETTINGS.variant;

  return {
    enabled,
    label,
    targetSection,
    showProjectName,
    variant,
  };
}

/**
 * Returns a shallow copy of `customizer` with updated Project Dashboard settings
 * stored under the reserved key without mutating existing schema fields.
 */
export function mergeThemeProjectDashboardSettings(
  customizer: Record<string, unknown> | undefined | null,
  patch: Partial<ThemeProjectDashboardSettings>
): Record<string, unknown> {
  const base = customizer ? { ...customizer } : {};
  const current = resolveThemeProjectDashboardSettings(base);
  const next = resolveThemeProjectDashboardSettings({
    [PROJECT_DASHBOARD_SETTINGS_KEY]: {
      ...current,
      ...patch,
    },
  });
  return {
    ...base,
    [PROJECT_DASHBOARD_SETTINGS_KEY]: next,
  };
}

/**
 * Resolves the default redirect href for a theme's Project Dashboard button.
 */
export function getDefaultDashboardHrefForSettings(
  projectId: string | undefined | null,
  settings: ThemeProjectDashboardSettings
): string {
  const root = getProjectDashboardRoot(projectId);
  if (settings.targetSection === 'overview') return root;
  return `${root}/${settings.targetSection}`;
}

/**
 * Rewrites any menu links targeting `/admin...` so they strictly navigate to the
 * owning project dashboard instead of Studio root or another project.
 */
export function scopeMenusToProject<
  TMenu extends { items: ReadonlyArray<{ href: string }> },
>(menus: ReadonlyArray<TMenu>, projectId: string | undefined | null): TMenu[] {
  return menus.map((menu) => ({
    ...menu,
    items: menu.items.map((item) =>
      typeof item.href === 'string' && item.href.startsWith('/admin')
        ? { ...item, href: resolveThemeProjectHref(projectId, item.href) }
        : item
    ),
  }));
}
