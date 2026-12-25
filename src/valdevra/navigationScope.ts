/**
 * Framework-level project-scope navigation helpers allowing plugins to stay
 * inside Level 2 (/admin/projects/:projectId/...) without importing from src/core/*.
 */

const PROJECT_ROUTE_RE = /^\/admin\/projects\/([^/?#]+)(?:\/|$)/;

/**
 * Returns the active projectId when pathname points inside an existing project
 * workspace. Explicitly returns null on Studio-level pages such as
 * /admin/projects or /admin/projects/new.
 */
export function extractActiveProjectId(pathname?: string): string | null {
  const rawPath =
    pathname ??
    (typeof window !== 'undefined' && window.location ? window.location.pathname : '');
  const match = rawPath.match(PROJECT_ROUTE_RE);
  if (!match || !match[1]) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  if (!decoded || decoded === 'new' || decoded.includes('..') || decoded.includes('/')) {
    return null;
  }
  return decoded;
}

/**
 * Resolves a plugin route to the active project's isolated extension route
 * (/admin/projects/:projectId/ext/:pluginId/:routeId) when invoked inside a
 * project, or falls back to the global Studio path when invoked from Studio.
 */
export function resolveScopedPluginPath(
  pluginId: string,
  routeId: string,
  studioFallback: string,
  pathname?: string
): string {
  const projectId = extractActiveProjectId(pathname);
  if (!projectId) return studioFallback;
  return `/admin/projects/${encodeURIComponent(projectId)}/ext/${encodeURIComponent(pluginId)}/${encodeURIComponent(routeId)}`;
}

/**
 * Resolves a "Back to Dashboard" target to the active project's overview when
 * inside a project, or to /admin when at Studio level.
 */
export function resolveScopedDashboardPath(pathname?: string): string {
  const projectId = extractActiveProjectId(pathname);
  if (!projectId) return '/admin';
  return `/admin/projects/${encodeURIComponent(projectId)}`;
}
