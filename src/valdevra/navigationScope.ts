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

/**
 * Returns a strict, path-safe storage scope identifier for browser persistence
 * and in-memory caches. Uses the explicit projectId when provided, otherwise
 * falls back to the active project route segment, or 'studio-global'.
 */
export function getScopedStorageId(projectId?: string | null): string {
  const candidate =
    projectId !== undefined ? projectId : extractActiveProjectId();
  const raw = typeof candidate === 'string' ? candidate.trim() : '';
  if (!raw || raw === 'new' || raw.includes('..') || raw.includes('/') || raw.includes('\\')) {
    return 'studio-global';
  }
  const safe = raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  return safe || 'studio-global';
}

const KNOWN_SCOPED_STORAGE_EXACT_PREFIXES = [
  'valdevra-social-network:appearance-v1:',
  'valdevra:loading-page:v1:',
  'ai-web-builder-pro:prefs:v1:',
  'ai-web-builder-pro:history:v1:',
  'valdevra.componentSnapshots.v1:',
  'valdevra.componentSnapshots.autoMedia.v1:',
] as const;

const KNOWN_SCOPED_STORAGE_MIDDLE_PREFIXES = [
  'valdevra:dashboard-widget-style:',
] as const;

/**
 * Purges browser localStorage entries owned by a deleted project and notifies
 * active runtime caches (via CustomEvent) to evict any in-memory copies.
 * Never removes 'studio-global' entries.
 */
export function purgeProjectBrowserScope(projectId: string): number {
  const scopeId = getScopedStorageId(projectId);
  if (scopeId === 'studio-global') return 0;
  let removed = 0;
  if (typeof window !== 'undefined') {
    try {
      const storage = window.localStorage;
      if (storage) {
        for (const prefix of KNOWN_SCOPED_STORAGE_EXACT_PREFIXES) {
          const key = `${prefix}${scopeId}`;
          if (storage.getItem(key) !== null) {
            storage.removeItem(key);
            removed += 1;
          }
        }
        if (typeof storage.length === 'number' && typeof storage.key === 'function') {
          const toDelete: string[] = [];
          for (let i = 0; i < storage.length; i += 1) {
            const k = storage.key(i);
            if (!k) continue;
            for (const midPrefix of KNOWN_SCOPED_STORAGE_MIDDLE_PREFIXES) {
              if (k.startsWith(`${midPrefix}${scopeId}:`)) {
                toDelete.push(k);
              }
            }
          }
          for (const k of toDelete) {
            storage.removeItem(k);
            removed += 1;
          }
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
    try {
      window.dispatchEvent(new CustomEvent('valdevra:project-deleted', { detail: { projectId: scopeId } }));
    } catch {
      // Ignore event dispatch restrictions
    }
  }
  return removed;
}


