import {
  VALDEVRA_ERROR_CODES,
  ValdevraValidationError,
  type ValdevraMenu,
  type ValdevraMenuItem,
  type ValdevraRouteCollision,
} from '@valdevra-cms/shared';

export interface NavigableRouteConfig {
  id: string;
  path: string;
  title: string;
  component?: unknown;
  Component?: unknown;
  permission?: string;
  priority?: number;
  registeredBy?: string;
}

export interface MatchedPluginRoute<TRoute extends NavigableRouteConfig = NavigableRouteConfig> {
  route: TRoute;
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

interface RouteMatchCandidate<TRoute extends NavigableRouteConfig> {
  route: TRoute;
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

function tryMatchPattern(
  pattern: string,
  pathname: string
): { params: Record<string, string>; specificity: number } | null {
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
    if (pSeg === undefined) return null;

    if (pSeg === '*') {
      params['*'] = pathSegments.slice(i).map((s) => safeDecodeSegment(s)).join('/');
      return { params, specificity: 1 };
    }

    const pathSeg = pathSegments[i];
    if (pathSeg === undefined) return null;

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

export function matchPluginRoute<TRoute extends NavigableRouteConfig>(
  routes: ReadonlyArray<TRoute>,
  pathname: string
): MatchedPluginRoute<TRoute> | null {
  const candidates: RouteMatchCandidate<TRoute>[] = [];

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

export function resolveRoutesWithCollisions<TRoute extends NavigableRouteConfig>(
  routes: Iterable<TRoute>,
  surface: 'admin' | 'public'
): { winners: TRoute[]; collisions: ValdevraRouteCollision[] } {
  const byPath = new Map<string, TRoute[]>();
  for (const route of routes) {
    const list = byPath.get(route.path) ?? [];
    list.push(route);
    byPath.set(route.path, list);
  }

  const winners: TRoute[] = [];
  const collisions: ValdevraRouteCollision[] = [];

  for (const [path, list] of byPath.entries()) {
    const sorted = [...list].sort(
      (a, b) =>
        (a.priority ?? 10) - (b.priority ?? 10) ||
        (a.registeredBy ?? '').localeCompare(b.registeredBy ?? '') ||
        a.id.localeCompare(b.id)
    );
    const winner = sorted[0];
    if (winner) {
      winners.push(winner);
    }
    if (sorted.length > 1 && winner) {
      collisions.push({
        path,
        surface,
        winnerId: winner.id,
        winnerPlugin: winner.registeredBy ?? 'core',
        shadowedIds: sorted.slice(1).map((r) => ({
          routeId: r.id,
          pluginId: r.registeredBy ?? 'core',
          priority: r.priority ?? 10,
        })),
      });
    }
  }

  return { winners, collisions };
}

export class RouteRegistry<TRoute extends NavigableRouteConfig = NavigableRouteConfig> {
  private readonly adminRoutes = new Map<string, TRoute>();
  private readonly publicRoutes = new Map<string, TRoute>();

  registerAdmin(route: TRoute): void {
    this.adminRoutes.set(route.id, route);
  }

  registerPublic(route: TRoute): void {
    this.publicRoutes.set(route.id, route);
  }

  unregisterByPlugin(pluginId: string): number {
    let removed = 0;
    for (const [id, r] of this.adminRoutes.entries()) {
      if (r.registeredBy === pluginId) {
        this.adminRoutes.delete(id);
        removed += 1;
      }
    }
    for (const [id, r] of this.publicRoutes.entries()) {
      if (r.registeredBy === pluginId) {
        this.publicRoutes.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  resolve(surface: 'admin' | 'public'): { winners: TRoute[]; collisions: ValdevraRouteCollision[] } {
    return resolveRoutesWithCollisions(
      surface === 'admin' ? this.adminRoutes.values() : this.publicRoutes.values(),
      surface
    );
  }

  match(surface: 'admin' | 'public', pathname: string): MatchedPluginRoute<TRoute> | null {
    const { winners } = this.resolve(surface);
    return matchPluginRoute(winners, pathname);
  }

  clear(): void {
    this.adminRoutes.clear();
    this.publicRoutes.clear();
  }
}

export class MenuManager {
  private readonly menus = new Map<string, ValdevraMenu>();

  constructor(initial: ReadonlyArray<ValdevraMenu> = []) {
    for (const m of initial) {
      this.save(m);
    }
  }

  list(): ValdevraMenu[] {
    return [...this.menus.values()].map((m) => ({
      ...m,
      items: [...m.items].sort((a, b) => a.order - b.order).map((i) => ({ ...i })),
    }));
  }

  getById(menuId: string): ValdevraMenu | undefined {
    const m = this.menus.get(menuId);
    if (!m) return undefined;
    return {
      ...m,
      items: [...m.items].sort((a, b) => a.order - b.order).map((i) => ({ ...i })),
    };
  }

  getByLocation(location: string): ValdevraMenu | undefined {
    for (const m of this.menus.values()) {
      if (m.location === location) {
        return this.getById(m.id);
      }
    }
    return undefined;
  }

  save(menu: ValdevraMenu): ValdevraMenu {
    if (!menu.id?.trim() || !menu.name?.trim()) {
      throw new ValdevraValidationError(
        'Menu requires non-empty id and name.',
        [VALDEVRA_ERROR_CODES.VALIDATION_ERROR],
        '@valdevra-cms/navigation'
      );
    }
    const normalized: ValdevraMenu = {
      ...menu,
      id: menu.id.trim(),
      name: menu.name.trim(),
      location: menu.location.trim() || 'primary',
      items: [...(menu.items ?? [])]
        .map((item, idx) => ({
          ...item,
          order: Number.isFinite(item.order) ? item.order : idx + 1,
        }))
        .sort((a, b) => a.order - b.order),
      updatedAt: new Date().toISOString(),
    };
    this.menus.set(normalized.id, normalized);
    return this.getById(normalized.id)!;
  }

  addItem(menuId: string, item: Omit<ValdevraMenuItem, 'order'> & { order?: number }): ValdevraMenu | undefined {
    const menu = this.menus.get(menuId);
    if (!menu) return undefined;
    const nextOrder = item.order ?? menu.items.length + 1;
    return this.save({
      ...menu,
      items: [...menu.items.filter((i) => i.id !== item.id), { ...item, order: nextOrder }],
    });
  }

  removeItem(menuId: string, itemId: string): ValdevraMenu | undefined {
    const menu = this.menus.get(menuId);
    if (!menu) return undefined;
    return this.save({
      ...menu,
      items: menu.items.filter((i) => i.id !== itemId),
    });
  }

  delete(menuId: string): boolean {
    return this.menus.delete(menuId);
  }
}
