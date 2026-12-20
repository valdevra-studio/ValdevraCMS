import type { ValdevraRouteConfig } from '@cmsvaldevra/sdk';

export interface MatchedPluginRoute {
  route: ValdevraRouteConfig;
  params: Record<string, string>;
}

function normalizePath(path: string): string {
  if (!path || path === '/') return '/';
  return path.endsWith('/') ? path.slice(0, -1) : path;
}

export function parseQueryString(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!search) return out;
  new URLSearchParams(search).forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

interface RouteMatchCandidate {
  route: ValdevraRouteConfig;
  params: Record<string, string>;
  specificity: number;
}

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function tryMatchPattern(pattern: string, pathname: string): { params: Record<string, string>; specificity: number } | null {
  const normPattern = normalizePath(pattern);
  const normPath = normalizePath(pathname);

  if (normPattern === normPath) {
    return { params: {}, specificity: 3 };
  }

  const patternSegments = normPattern === '/' ? [] : normPattern.slice(1).split('/');
  const pathSegments = normPath === '/' ? [] : normPath.slice(1).split('/');
  const params: Record<string, string> = {};

  for (let i = 0; i < patternSegments.length; i += 1) {
    const pSeg = patternSegments[i];
    if (pSeg === undefined) {
      return null;
    }
    if (pSeg === '*') {
      params['*'] = pathSegments.slice(i).map((s) => safeDecodeSegment(s)).join('/');
      return { params, specificity: 1 };
    }
    const pathSeg = pathSegments[i];
    if (pathSeg === undefined) {
      return null;
    }
    if (pSeg.startsWith(':') && pSeg.length > 1) {
      const key = pSeg.slice(1);
      params[key] = safeDecodeSegment(pathSeg);
      continue;
    }
    if (pSeg !== pathSeg) {
      return null;
    }
  }

  if (patternSegments.length !== pathSegments.length) {
    return null;
  }

  return { params, specificity: 2 };
}

export function matchPluginRoute(
  routes: ValdevraRouteConfig[],
  pathname: string
): MatchedPluginRoute | null {
  const candidates: RouteMatchCandidate[] = [];

  for (const route of routes) {
    const match = tryMatchPattern(route.path, pathname);
    if (match) {
      candidates.push({
        route,
        params: match.params,
        specificity: match.specificity,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.specificity !== a.specificity) {
      return b.specificity - a.specificity;
    }
    return (a.route.priority ?? 10) - (b.route.priority ?? 10);
  });

  const best = candidates[0];
  return best ? { route: best.route, params: best.params } : null;
}
