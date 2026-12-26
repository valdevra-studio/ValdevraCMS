import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Express } from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { API_VERSION, type ValdevraPlugin, type ValdevraTheme } from '@cmsvaldevra/sdk';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { z } from '@/src/valdevra/zodCompat';
import { ValdevraKernel } from '../kernel';
import { parseAdminRoute, resolveProjectPluginRoute } from '../routes';
import { MemoryDataAdapter } from '../storage/adapter';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { createStudioAuthService } from '../../server/studioAuth';
import { decryptVaultSecret } from '../../server/configVaultCrypto';

function makeTestTheme(id: string): ValdevraTheme {
  const Empty = () => null;
  return {
    manifest: {
      id,
      name: `Theme ${id}`,
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: `Test theme ${id}`,
      supports: { darkMode: false, menus: ['primary'], widgetAreas: ['frontend.sidebar'] },
    },
    tokens: {
      colors: {
        background: '#ffffff',
        surface: '#f8fafc',
        surfaceMuted: '#f1f5f9',
        text: '#0f172a',
        textMuted: '#64748b',
        border: '#e2e8f0',
        accent: '#0f172a',
        accentText: '#ffffff',
      },
      typography: { displayFont: 'sans-serif', bodyFont: 'sans-serif', monoFont: 'monospace' },
      spacing: { containerMax: '1120px', sectionGap: '2rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizerSchema: z.object({ accentColor: z.string() }),
    customizerDefaults: { accentColor: '#0f172a' },
    templates: { Shell: Empty, Home: Empty, Single: Empty, Page: Empty, Archive: Empty, NotFound: Empty },
  };
}

function makeTestPlugin(
  id: string,
  opts?: {
    adminRoutePath?: string;
    onActivate?: ValdevraPlugin['onActivate'];
    onDeactivate?: ValdevraPlugin['onDeactivate'];
  }
): ValdevraPlugin {
  return {
    manifest: {
      id,
      name: `Plugin ${id}`,
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: `Test plugin ${id}`,
      permissions: [
        'routes:admin',
        'ui:menus',
        'storage:read',
        'storage:write',
        'settings:read',
        'settings:write',
      ],
    },
    onActivate:
      opts?.onActivate ??
      ((api) => {
        if (opts?.adminRoutePath) {
          api.ui.registerAdminMenuItem({
            id: `${id}-menu`,
            label: `Menu ${id}`,
            path: opts.adminRoutePath,
            group: 'Extensions',
            icon: 'Puzzle',
          });
          api.routes.registerAdminRoute({
            id: `${id}-panel`,
            path: opts.adminRoutePath,
            title: `Plugin ${id}`,
            Component: () => null,
          });
        }
      }),
    onDeactivate: opts?.onDeactivate,
  };
}

async function invokeExpress(
  app: Express,
  method: string,
  url: string,
  body?: unknown,
  headers?: Record<string, string>
): Promise<{ status: number; json: Record<string, unknown> }> {
  const reqUrl = new URL(url, 'http://domain.com');
  const query: Record<string, string> = {};
  reqUrl.searchParams.forEach((v, k) => {
    query[k] = v;
  });
  const req = {
    method,
    url: reqUrl.pathname,
    originalUrl: reqUrl.pathname,
    path: reqUrl.pathname,
    query,
    params: {},
    headers: { 'content-type': 'application/json', host: 'domain.com', ...(headers ?? {}) },
    body,
  };

  return new Promise((resolve) => {
    let statusCode = 200;
    const res = {
      statusCode: 200,
      headersSent: false,
      setHeader() {
        return res;
      },
      getHeader() {
        return undefined;
      },
      status(code: number) {
        statusCode = code;
        res.statusCode = code;
        return res;
      },
      json(payload: Record<string, unknown>) {
        res.headersSent = true;
        resolve({ status: statusCode, json: payload });
        return res;
      },
      send(payload: unknown) {
        res.headersSent = true;
        resolve({
          status: statusCode,
          json: typeof payload === 'string' ? { text: payload } : (payload as Record<string, unknown>),
        });
        return res;
      },
    };
    const handler = app as unknown as (rq: unknown, rs: unknown, next: (err?: unknown) => void) => void;
    handler(req, res, (err) => {
      resolve(err ? { status: 500, json: { error: String(err) } } : { status: 404, json: { error: 'Not found' } });
    });
  });
}

describe('Strict Project Isolation & Project-Owned Extensions (Kernel)', () => {
  it('isolates plugin install, activation, uninstall, and config between Project A and Project B', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();
    kernel.registerPlugin(makeTestPlugin('alpha-ext'));
    kernel.registerPlugin(makeTestPlugin('beta-ext'));

    const resA = await kernel.createProject({ name: 'Project A', slug: 'proj-a', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const resB = await kernel.createProject({ name: 'Project B', slug: 'proj-b', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(resA.ok && resB.ok).toBe(true);
    if (!resA.ok || !resB.ok) return;

    const projA = resA.project.id;
    const projB = resB.project.id;

    // 1 & 2: Install & activate alpha in A, install only (inactive) beta in A
    expect(await kernel.activatePluginInProject(projA, 'alpha-ext')).toBe(true);
    expect(await kernel.installPluginInProject(projA, 'beta-ext')).toBe(true);
    expect(await kernel.activatePluginInProject(projB, 'beta-ext')).toBe(true);

    const stateA = kernel.getProjectState(projA)!;
    const stateB = kernel.getProjectState(projB)!;
    expect(stateA.installedPlugins).toContain('alpha-ext');
    expect(stateA.enabledPlugins).toContain('alpha-ext');
    expect(stateA.installedPlugins).toContain('beta-ext');
    expect(stateA.enabledPlugins).not.toContain('beta-ext');

    expect(stateB.installedPlugins).not.toContain('alpha-ext');
    expect(stateB.enabledPlugins).not.toContain('alpha-ext');
    expect(stateB.enabledPlugins).toContain('beta-ext');

    // 4: Plugin configuration in A cannot be read from B
    await kernel.configurePluginInProject(projA, 'beta-ext', { apiBaseUrl: 'https://a.example' });
    await kernel.configurePluginInProject(projB, 'beta-ext', { apiBaseUrl: 'https://b.example' });
    expect(kernel.getProjectPluginConfig(projA, 'beta-ext')).toEqual({ apiBaseUrl: 'https://a.example' });
    expect(kernel.getProjectPluginConfig(projB, 'beta-ext')).toEqual({ apiBaseUrl: 'https://b.example' });

    // 9: Uninstalling beta-ext from A leaves B and catalog intact
    await kernel.uninstallPluginFromProject(projA, 'beta-ext', { purgeData: true });
    expect(kernel.getProjectState(projA)!.installedPlugins).not.toContain('beta-ext');
    expect(kernel.getProjectPluginConfig(projA, 'beta-ext')).toEqual({});
    expect(kernel.getProjectState(projB)!.enabledPlugins).toContain('beta-ext');
    expect(kernel.getProjectPluginConfig(projB, 'beta-ext')).toEqual({ apiBaseUrl: 'https://b.example' });
    expect(kernel.getPluginById('beta-ext')).toBeDefined();
  });

  it('isolates themes, customizers, pluginStorage, and cache namespaces across projects and Studio', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();
    kernel.registerTheme(makeTestTheme('theme-alpha'));
    kernel.registerTheme(makeTestTheme('theme-beta'));

    const resA = await kernel.createProject({ name: 'Alpha', slug: 'alpha-t', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const resB = await kernel.createProject({ name: 'Beta', slug: 'beta-t', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(resA.ok && resB.ok).toBe(true);
    if (!resA.ok || !resB.ok) return;

    const projA = resA.project.id;
    const projB = resB.project.id;
    const studioDashboardThemeBefore = kernel.getSnapshot().activeDashboardThemeId;

    // 3: Activating theme in A never changes B or Studio dashboard theme
    await kernel.activateThemeInProject(projA, 'theme-alpha');
    await kernel.activateThemeInProject(projB, 'theme-beta');
    await kernel.configureThemeInProject(projA, 'theme-alpha', { accentColor: '#ff0000' });
    await kernel.configureThemeInProject(projB, 'theme-beta', { accentColor: '#00ff00' });

    expect(kernel.getProjectState(projA)!.activeThemeId).toBe('theme-alpha');
    expect(kernel.getProjectState(projB)!.activeThemeId).toBe('theme-beta');
    expect(kernel.getSnapshot().activeDashboardThemeId).toBe(studioDashboardThemeBefore);
    expect(kernel.getProjectThemeConfig(projA, 'theme-alpha')).toEqual({ accentColor: '#ff0000' });
    expect(kernel.getProjectThemeConfig(projB, 'theme-alpha')).toEqual({});

    // 6: Plugin storage strictly isolated per project
    await kernel.setProjectPluginStorage(projA, 'crm-ext', 'tenantSecretToken', 'only-in-a');
    expect(kernel.getProjectPluginStorage(projA, 'crm-ext', 'tenantSecretToken')).toBe('only-in-a');
    expect(kernel.getProjectPluginStorage(projB, 'crm-ext', 'tenantSecretToken')).toBeNull();

    // Also verify switching project context isolates live pluginStorage bucket
    await kernel.switchProjectContext(projA);
    expect(kernel.getProjectPluginStorage(projA, 'crm-ext', 'tenantSecretToken')).toBe('only-in-a');
    expect(kernel.getProjectState(projA)?.pluginStorage?.['crm-ext']?.data?.tenantSecretToken).toBe('only-in-a');
    await kernel.switchProjectContext(projB);
    expect(kernel.getProjectState(projB)?.pluginStorage?.['crm-ext']).toBeUndefined();

    // 7: Cache namespace isolation
    const cacheA = kernel.getProjectCache(projA, 'crm-ext');
    const cacheB = kernel.getProjectCache(projB, 'crm-ext');
    await cacheA.set('profile', { owner: 'A' });
    await cacheB.set('profile', { owner: 'B' });
    expect(await cacheA.get('profile')).toEqual({ owner: 'A' });
    expect(await cacheB.get('profile')).toEqual({ owner: 'B' });
    await cacheA.clear?.();
    expect(await cacheA.get('profile')).toBeNull();
    expect(await cacheB.get('profile')).toEqual({ owner: 'B' });
  });

  it('isolates both website themes and dashboard themes independently per project across switches and rapid concurrent transitions', async () => {
    const { DASHBOARD_THEME_CATALOG_DATABASE } = await import('../../catalog/dashboardThemesCatalog');
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    for (const entry of DASHBOARD_THEME_CATALOG_DATABASE) {
      kernel.registerCatalogDashboardTheme(entry);
    }
    await kernel.boot();
    kernel.registerTheme(makeTestTheme('theme-alpha'));
    kernel.registerTheme(makeTestTheme('theme-beta'));

    const resA = await kernel.createProject({ name: 'Site A', slug: 'site-a-iso', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const resB = await kernel.createProject({ name: 'Site B', slug: 'site-b-iso', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(resA.ok && resB.ok).toBe(true);
    if (!resA.ok || !resB.ok) return;

    const projA = resA.project.id;
    const projB = resB.project.id;

    // Activate different frontend + dashboard themes inside Project A
    await kernel.switchProjectContext(projA);
    await kernel.switchTheme('theme-alpha');
    await kernel.switchDashboardTheme('dashboard-control-center');
    expect(kernel.getProjectState(projA)!.activeThemeId).toBe('theme-alpha');
    expect(kernel.getProjectState(projA)!.activeDashboardThemeId).toBe('dashboard-control-center');

    // Switch to Project B -> MUST NOT inherit Project A's frontend OR dashboard theme
    await kernel.switchProjectContext(projB);
    expect(kernel.getSnapshot().activeThemeId).not.toBe('theme-alpha');
    expect(kernel.getSnapshot().activeDashboardThemeId).not.toBe('dashboard-control-center');

    await kernel.switchTheme('theme-beta');
    await kernel.switchDashboardTheme('dashboard-editorial-studio');

    // Rapid concurrent project switches stay serialized and preserve each project's own themes
    await Promise.all([
      kernel.switchProjectContext(projA),
      kernel.switchProjectContext(projB),
      kernel.switchProjectContext(projA),
    ]);
    expect(kernel.getSnapshot().activeProjectContextId).toBe(projA);
    expect(kernel.getSnapshot().activeThemeId).toBe('theme-alpha');
    expect(kernel.getSnapshot().activeDashboardThemeId).toBe('dashboard-control-center');
    expect(kernel.getProjectState(projA)!.activeThemeId).toBe('theme-alpha');
    expect(kernel.getProjectState(projA)!.activeDashboardThemeId).toBe('dashboard-control-center');
    expect(kernel.getProjectState(projB)!.activeThemeId).toBe('theme-beta');
    expect(kernel.getProjectState(projB)!.activeDashboardThemeId).toBe('dashboard-editorial-studio');

    // Updating Project B via updateProjectTheme also registers it inside installedThemes without affecting Project A
    await kernel.updateProjectTheme(projB, 'theme-alpha');
    expect(kernel.getProjectState(projB)!.activeThemeId).toBe('theme-alpha');
    expect(kernel.getProjectState(projB)!.installedThemes).toContain('theme-alpha');
    expect(kernel.getProjectState(projA)!.activeThemeId).toBe('theme-alpha');
    expect(kernel.getProjectState(projA)!.activeDashboardThemeId).toBe('dashboard-control-center');
    expect(kernel.getProjectState(projB)!.activeDashboardThemeId).toBe('dashboard-editorial-studio');

    // Simulate full browser reload while Project B's working state was last persisted
    const sharedAdapter = new MemoryDataAdapter();
    const k1 = new ValdevraKernel({ adapter: sharedAdapter, disableBroadcast: true });
    await k1.boot();
    k1.registerTheme(makeTestTheme('theme-alpha'));
    k1.registerTheme(makeTestTheme('theme-beta'));
    const rootId = k1.getSnapshot().rootProjectId;
    const rootInitialTheme = k1.getProjectState(rootId)!.activeThemeId;
    const second = await k1.createProject({ name: 'Reload B', slug: 'reload-b', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    await k1.switchProjectContext(second.project.id);
    await k1.switchTheme('theme-beta');

    // Fresh kernel simulates reloading /admin/projects/project-default/themes
    const k2 = new ValdevraKernel({ adapter: sharedAdapter, disableBroadcast: true });
    await k2.boot();
    k2.registerTheme(makeTestTheme('theme-alpha'));
    k2.registerTheme(makeTestTheme('theme-beta'));
    // Even BEFORE switchProjectContext, Studio boot must NOT show Project B's theme
    expect(k2.getSnapshot().activeThemeId).toBe(rootInitialTheme);
    // Creating Project C in Studio (activeProjectContextId === null) must NOT overwrite root project's theme
    const third = await k2.createProject({ name: 'Studio C', slug: 'studio-c', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(third.ok).toBe(true);
    expect(k2.getProjectState(rootId)!.activeThemeId).toBe(rootInitialTheme);
    await k2.switchProjectContext(rootId);
    expect(k2.getProjectState(rootId)!.activeThemeId).toBe(rootInitialTheme);
    expect(k2.getSnapshot().activeThemeId).toBe(rootInitialTheme);
    expect(k2.getProjectState(second.project.id)!.activeThemeId).toBe('theme-beta');
  });

  it('prevents cross-project leaks during out-of-context activations, dashboard theme switches, and cross-tab sync', async () => {
    const { DASHBOARD_THEME_CATALOG_DATABASE } = await import('../../catalog/dashboardThemesCatalog');
    const { activateThemeWithDependencies, activateDashboardThemeWithDependencies } = await import('../themeActivation');
    const sharedAdapter = new MemoryDataAdapter();

    const coreStub: ValdevraPlugin = {
      manifest: {
        id: 'valdevra-core-pro',
        name: 'Valdevra Core Pro',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Valdevra',
        description: 'Core runtime module stub',
        isCoreModule: true,
        permissions: [],
      },
      onActivate: () => {},
    };

    const tabA = new ValdevraKernel({ adapter: sharedAdapter, disableBroadcast: true });
    tabA.registerPlugin(coreStub);
    for (const entry of DASHBOARD_THEME_CATALOG_DATABASE) {
      tabA.registerCatalogDashboardTheme(entry);
    }
    await tabA.boot();
    tabA.registerTheme(makeTestTheme('theme-alpha'));
    tabA.registerTheme(makeTestTheme('theme-beta'));
    tabA.registerPlugin(makeTestPlugin('link-a-ext'));
    tabA.registerPlugin(makeTestPlugin('link-b-ext'));

    const pA = await tabA.createProject({ name: 'Tab A', slug: 'tab-a-iso', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const pB = await tabA.createProject({ name: 'Tab B', slug: 'tab-b-iso', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(pA.ok && pB.ok).toBe(true);
    if (!pA.ok || !pB.ok) return;

    const projA = pA.project.id;
    const projB = pB.project.id;

    // Tab A is explicitly inside Project A
    await tabA.switchProjectContext(projA);
    await activateThemeWithDependencies(tabA, 'theme-alpha', { projectId: projA });
    await activateDashboardThemeWithDependencies(tabA, 'dashboard-control-center', { projectId: projA });
    await tabA.configureDashboardThemeInProject(projA, 'dashboard-control-center', { accentColor: '#ff1122' });
    expect(await tabA.activatePluginFromThemeInProject(projA, 'theme-alpha', 'link-a-ext')).toBe(true);

    // Out-of-context mutation targeting Project B while Tab A is STILL inside Project A (simulates SPA mid-switch race)
    await activateThemeWithDependencies(tabA, 'theme-beta', { projectId: projB });
    await activateDashboardThemeWithDependencies(tabA, 'dashboard-editorial-studio', { projectId: projB });
    await tabA.configureDashboardThemeInProject(projB, 'dashboard-editorial-studio', { accentColor: '#11aa55' });
    expect(await tabA.activatePluginFromThemeInProject(projB, 'theme-beta', 'link-b-ext')).toBe(true);

    // Tab A's active working state AND Project A's bucket remain untouched!
    expect(tabA.getSnapshot().activeProjectContextId).toBe(projA);
    expect(tabA.getSnapshot().activeThemeId).toBe('theme-alpha');
    expect(tabA.getSnapshot().activeDashboardThemeId).toBe('dashboard-control-center');
    expect(tabA.getProjectState(projA)!.activeThemeId).toBe('theme-alpha');
    expect(tabA.getProjectState(projA)!.activeDashboardThemeId).toBe('dashboard-control-center');
    expect(tabA.getProjectDashboardThemeConfig(projA, 'dashboard-control-center').accentColor).toBe('#ff1122');
    expect(tabA.getProjectState(projA)!.themeLinkedPlugins?.['theme-alpha']).toContain('link-a-ext');
    expect(tabA.getProjectState(projA)!.themeLinkedPlugins?.['theme-beta']).toBeUndefined();

    // Project B has its own independent themes, config, and links
    expect(tabA.getProjectState(projB)!.activeThemeId).toBe('theme-beta');
    expect(tabA.getProjectState(projB)!.activeDashboardThemeId).toBe('dashboard-editorial-studio');
    expect(tabA.getProjectDashboardThemeConfig(projB, 'dashboard-editorial-studio').accentColor).toBe('#11aa55');
    expect(tabA.getProjectState(projB)!.themeLinkedPlugins?.['theme-beta']).toContain('link-b-ext');
    expect(tabA.getProjectState(projB)!.themeLinkedPlugins?.['theme-alpha']).toBeUndefined();

    // Simulate missing theme rejected cleanly without mutating bucket
    expect(await tabA.updateProjectTheme(projB, 'does-not-exist-theme')).toBe(false);
    expect(tabA.getProjectState(projB)!.activeThemeId).toBe('theme-beta');

    // Rollback inside Project B only rolls back Project B, never Project A
    await tabA.rollbackDashboardThemeInProject(projB);
    expect(tabA.getProjectState(projB)!.activeDashboardThemeId).not.toBe('dashboard-editorial-studio');
    expect(tabA.getProjectState(projA)!.activeDashboardThemeId).toBe('dashboard-control-center');

    // Simulate cross-tab sync: Tab B boots into Project B, then Tab A updates Project A and persists
    const tabB = new ValdevraKernel({ adapter: sharedAdapter, disableBroadcast: true });
    for (const entry of DASHBOARD_THEME_CATALOG_DATABASE) {
      tabB.registerCatalogDashboardTheme(entry);
    }
    await tabB.boot();
    tabB.registerTheme(makeTestTheme('theme-alpha'));
    tabB.registerTheme(makeTestTheme('theme-beta'));
    await tabB.switchProjectContext(projB);
    expect(tabB.getSnapshot().activeThemeId).toBe('theme-beta');

    // Tab A switches Project A to theme-alpha -> persists global working state = theme-alpha
    await tabA.switchTheme('theme-alpha');
    // Tab B reloads from shared adapter (simulating BroadcastChannel event) -> MUST stay on theme-beta!
    await (tabB as unknown as { reloadFromAdapter: () => Promise<void> }).reloadFromAdapter();
    expect(tabB.getSnapshot().activeThemeId).toBe('theme-beta');
    expect(tabB.getProjectState(projB)!.activeThemeId).toBe('theme-beta');
  });

  it('scopes project plugin routes away from Studio, disposes on switch/disable, and survives plugin failure', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    kernel.registerPlugin({
      manifest: {
        id: 'valdevra-core-pro',
        name: 'Valdevra Core Pro',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Valdevra',
        description: 'Core runtime module stub',
        isCoreModule: true,
        permissions: [],
      },
      onActivate: () => {},
    });
    await kernel.boot();
    kernel.registerPlugin(makeTestPlugin('proj-route-ext', { adminRoutePath: '/admin/custom-tool' }));
    kernel.registerPlugin(
      makeTestPlugin('broken-ext', {
        onActivate: () => {
          throw new Error('Simulated runtime crash inside project plugin');
        },
      })
    );

    const resA = await kernel.createProject({ name: 'Alpha', slug: 'alpha-r', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const resB = await kernel.createProject({ name: 'Beta', slug: 'beta-r', blueprintId: 'corporate-website', domainStrategy: 'path' });
    if (!resA.ok || !resB.ok) throw new Error('Failed to create projects');

    const projA = resA.project.id;
    const projB = resB.project.id;

    // Switch into A and activate route plugin
    await kernel.switchProjectContext(projA);
    expect(await kernel.activatePluginInProject(projA, 'proj-route-ext')).toBe(true);

    // 10: Route & menu MUST be scoped under /admin/projects/<projA>/ext/..., never hijacking Studio /admin/settings
    const routesInA = kernel.getSnapshot().adminRoutes.filter((r) => r.registeredBy === 'proj-route-ext');
    expect(routesInA.length).toBe(1);
    expect(routesInA[0]!.path).toBe(`/admin/projects/${projA}/ext/proj-route-ext/proj-route-ext-panel`);
    const menusInA = kernel.getSnapshot().adminMenuItems.filter((m) => m.registeredBy === 'proj-route-ext');
    expect(menusInA.length).toBe(1);
    expect(menusInA[0]!.path).toBe(`/admin/projects/${projA}/ext/proj-route-ext/proj-route-ext-panel`);
    expect(parseAdminRoute(menusInA[0]!.path)).toEqual({
      kind: 'project-ext',
      projectId: projA,
      pluginId: 'proj-route-ext',
      routeId: 'proj-route-ext-panel',
    });

    // 11 & 12: Switching to B or Studio disposes A's active plugin registrations (routes + menus)
    await kernel.switchProjectContext(projB);
    expect(kernel.getSnapshot().adminRoutes.filter((r) => r.registeredBy === 'proj-route-ext').length).toBe(0);
    expect(kernel.getSnapshot().adminMenuItems.filter((m) => m.registeredBy === 'proj-route-ext').length).toBe(0);

    await kernel.switchProjectContext(null);
    expect(kernel.getSnapshot().adminRoutes.filter((r) => r.registeredBy === 'proj-route-ext').length).toBe(0);

    // Returning to A re-mounts its enabled plugin strictly inside A's scope
    await kernel.switchProjectContext(projA);
    expect(kernel.getSnapshot().adminRoutes.filter((r) => r.registeredBy === 'proj-route-ext').length).toBe(1);
    expect(kernel.getSnapshot().adminMenuItems.filter((m) => m.registeredBy === 'proj-route-ext')[0]!.path).toBe(
      `/admin/projects/${projA}/ext/proj-route-ext/proj-route-ext-panel`
    );

    // Disabling inside A removes its active registrations
    await kernel.deactivatePluginInProject(projA, 'proj-route-ext');
    expect(kernel.getSnapshot().adminRoutes.filter((r) => r.registeredBy === 'proj-route-ext').length).toBe(0);

    // 13 & 15: A crashing plugin inside Project B does not crash Studio or Project A
    const bucketB = kernel.getProjectState(projB)!;
    bucketB.installedPlugins.push('broken-ext');
    bucketB.enabledPlugins.push('broken-ext');
    await kernel.switchProjectContext(projB);
    await kernel.switchProjectContext(null);
    expect(kernel.getSnapshot().booted).toBe(true);
    expect(kernel.getSnapshot().projects.length).toBeGreaterThanOrEqual(3);
  });

  it('respects deletion retention policy (archive-backup vs purge) and clears scoped cache', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();

    const pArchive = await kernel.createProject({ name: 'ArchiveMe', slug: 'archive-me', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const pPurge = await kernel.createProject({ name: 'PurgeMe', slug: 'purge-me', blueprintId: 'corporate-website', domainStrategy: 'path' });
    if (!pArchive.ok || !pPurge.ok) throw new Error('Project creation failed');

    await kernel.getProjectCache(pArchive.project.id).set('k1', 'v1');
    await kernel.getProjectCache(pPurge.project.id).set('k2', 'v2');

    // 14: Archive backup retention retains pre-deletion backup while clearing live state & cache
    const delArch = await kernel.deleteProject(pArchive.project.id, { retentionPolicy: 'archive-backup' });
    expect(delArch.ok).toBe(true);
    expect(kernel.getProjectById(pArchive.project.id)).toBeUndefined();
    expect(await kernel.getProjectCache(pArchive.project.id).get('k1')).toBeNull();
    expect((kernel.getSnapshot().projectBackups?.[pArchive.project.id] ?? []).length).toBe(1);

    // Purge removes backups, live state, and cache
    const delPurge = await kernel.deleteProject(pPurge.project.id, { retentionPolicy: 'purge' });
    expect(delPurge.ok).toBe(true);
    expect(kernel.getProjectById(pPurge.project.id)).toBeUndefined();
    expect(await kernel.getProjectCache(pPurge.project.id).get('k2')).toBeNull();
    expect(kernel.getSnapshot().projectBackups?.[pPurge.project.id]).toBeUndefined();
  });
});

describe('Server-Side Project Extension & Secret Isolation (/api/studio/projects/:id/*)', () => {
  const originalMasterKey = process.env.VALDEVRA_CONFIG_MASTER_KEY;

  afterEach(() => {
    if (originalMasterKey === undefined) delete process.env.VALDEVRA_CONFIG_MASTER_KEY;
    else process.env.VALDEVRA_CONFIG_MASTER_KEY = originalMasterKey;
  });

  it('enforces auth, RBAC, plugin/theme scoping, public env guardrails, and AAD-bound encrypted secrets', async () => {
    process.env.VALDEVRA_CONFIG_MASTER_KEY = 'a'.repeat(64);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-iso-'));
    const storePath = path.join(tmpDir, 'studio-projects.json');

    try {
      const authService = createStudioAuthService({ persistencePath: null });
      const app = express();
      const store = mountStudioProjectRoutes(app, {
        primaryRootDomain: 'domain.com',
        persistencePath: storePath,
        authService,
      });

      const superSession = authService.issueSessionForUser('user-superadmin', 'superadmin');
      const devASession = authService.issueSessionForUser('user-dev-a', 'member');
      const superHeaders = { authorization: `Bearer ${superSession.token}` };
      const devAHeaders = { authorization: `Bearer ${devASession.token}` };

      const createA = await invokeExpress(app, 'POST', '/api/studio/projects', { name: 'Alpha', slug: 'alpha-api', blueprintId: 'corporate-website', domainStrategy: 'path' }, superHeaders);
      const createB = await invokeExpress(app, 'POST', '/api/studio/projects', { name: 'Beta', slug: 'beta-api', blueprintId: 'corporate-website', domainStrategy: 'path' }, superHeaders);
      const projA = (createA.json.project as { id: string }).id;
      const projB = (createB.json.project as { id: string }).id;

      // Grant developer access ONLY to Project A
      await invokeExpress(app, 'POST', `/api/studio/projects/${projA}/members`, { userId: 'user-dev-a', roleId: 'developer' }, superHeaders);

      // Dev A can install/activate/configure plugin in Project A
      expect((await invokeExpress(app, 'POST', `/api/studio/projects/${projA}/plugins/shop-ext/install`, undefined, devAHeaders)).status).toBe(200);
      expect((await invokeExpress(app, 'POST', `/api/studio/projects/${projA}/plugins/shop-ext/activate`, undefined, devAHeaders)).status).toBe(200);
      expect((await invokeExpress(app, 'PUT', `/api/studio/projects/${projA}/plugins/shop-ext/config`, { currency: 'EUR' }, devAHeaders)).status).toBe(200);

      // Project B cannot see Project A's plugin or config
      const extB = await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/extensions`, undefined, superHeaders);
      expect((extB.json.installedPlugins as string[])).not.toContain('shop-ext');
      const cfgB = await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/plugins/shop-ext/config`, undefined, superHeaders);
      expect(cfgB.json.config).toEqual({});

      // Cross-project access attempts by Dev A are blocked with 403
      expect((await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/extensions`, undefined, devAHeaders)).status).toBe(403);
      expect((await invokeExpress(app, 'PUT', `/api/studio/projects/${projB}/plugins/shop-ext/config`, { currency: 'USD' }, devAHeaders)).status).toBe(403);
      expect((await invokeExpress(app, 'PUT', `/api/studio/projects/${projB}/themes/theme-b/activate`, undefined, devAHeaders)).status).toBe(403);
      expect((await invokeExpress(app, 'GET', `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/extensions`, undefined, devAHeaders)).status).toBe(403);

      // Public env rejects secret-like keys
      const badEnv = await invokeExpress(app, 'PUT', `/api/studio/projects/${projA}/env/production`, { key: 'STRIPE_SECRET_KEY', value: 'sk_test_bad' }, devAHeaders);
      expect(badEnv.status).toBe(400);
      expect(badEnv.json.code).toBe('SECRET_IN_PUBLIC_ENV');

      // 5: Secret encrypted at rest, never returned in GET or written in plaintext on disk
      const secretVal = 'super-secret-value-only-a';
      const putSecret = await invokeExpress(app, 'PUT', `/api/studio/projects/${projA}/secrets/production/STRIPE_SECRET_KEY`, { value: secretVal }, devAHeaders);
      expect(putSecret.status).toBe(200);
      expect(putSecret.json.alg).toBe('aes-256-gcm');

      const listA = await invokeExpress(app, 'GET', `/api/studio/projects/${projA}/secrets/production`, undefined, devAHeaders);
      expect(listA.status).toBe(200);
      expect(JSON.stringify(listA.json)).not.toContain(secretVal);
      expect((listA.json.secrets as Array<{ key: string }>).map((s) => s.key)).toEqual(['STRIPE_SECRET_KEY']);

      const diskText = fs.readFileSync(storePath, 'utf-8');
      expect(diskText).not.toContain(secretVal);

      // Cross-project secret access is blocked
      expect((await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/secrets/production`, undefined, devAHeaders)).status).toBe(403);
      expect(store.getProjectSecretValue(projA, 'production', 'STRIPE_SECRET_KEY')).toBe(secretVal);
      expect(store.getProjectSecretValue(projB, 'production', 'STRIPE_SECRET_KEY')).toBeNull();

      // Verify AES-256-GCM AAD prevents ciphertext transplant from Project A to Project B
      const persisted = JSON.parse(diskText) as {
        projectSecrets: Record<string, Record<string, Record<string, Parameters<typeof decryptVaultSecret>[0]>>>;
      };
      const envA = persisted.projectSecrets[projA]!.production!.STRIPE_SECRET_KEY!;
      expect(() =>
        decryptVaultSecret(envA, `project:${projB}:env:production:secret:STRIPE_SECRET_KEY`)
      ).toThrow();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('keeps Core Pro, Developer API, Dashboard Themes, uploads, and plugin settings routes inside the active project', () => {
    expect(parseAdminRoute('/admin/projects/proj-a/core')).toEqual({
      kind: 'project-core',
      projectId: 'proj-a',
      sectionId: undefined,
    });
    expect(parseAdminRoute('/admin/projects/proj-a/core/mesh')).toEqual({
      kind: 'project-core',
      projectId: 'proj-a',
      sectionId: 'mesh',
    });
    expect(parseAdminRoute('/admin/projects/proj-a/api/theme-api')).toEqual({
      kind: 'project-api',
      projectId: 'proj-a',
      tab: 'theme-api',
    });
    expect(parseAdminRoute('/admin/projects/proj-a/dashboard-themes')).toEqual({
      kind: 'project-dashboard-themes',
      projectId: 'proj-a',
    });
    expect(parseAdminRoute('/admin/projects/proj-a/dashboard-theme/appearance')).toEqual({
      kind: 'project-dashboard-theme',
      projectId: 'proj-a',
      sectionId: 'appearance',
    });
    expect(parseAdminRoute('/admin/projects/proj-a/dashboard-themes/obsidian/appearance')).toEqual({
      kind: 'project-dashboard-theme-settings',
      projectId: 'proj-a',
      themeId: 'obsidian',
      sectionId: 'appearance',
    });
    expect(parseAdminRoute('/admin/projects/proj-a/themes/install')).toEqual({
      kind: 'project-themes-install',
      projectId: 'proj-a',
    });
    expect(parseAdminRoute('/admin/projects/proj-a/plugins/install')).toEqual({
      kind: 'project-plugins-install',
      projectId: 'proj-a',
    });

    const mounted = [
      {
        registeredBy: 'valdevra-ai-agent-development-platform',
        path: '/admin/projects/proj-a/ext/valdevra-ai-agent-development-platform/ai-platform-workspace',
      },
    ];
    expect(
      resolveProjectPluginRoute(
        mounted,
        'proj-a',
        'valdevra-ai-agent-development-platform',
        '/admin/ai-platform',
        'view=settings'
      )
    ).toBe(
      '/admin/projects/proj-a/ext/valdevra-ai-agent-development-platform/ai-platform-workspace?view=settings'
    );
    expect(
      resolveProjectPluginRoute(
        mounted,
        'proj-b',
        'valdevra-ai-agent-development-platform',
        '/admin/ai-platform',
        'view=settings'
      )
    ).toBe('/admin/projects/proj-b/plugins/valdevra-ai-agent-development-platform');
    expect(
      resolveProjectPluginRoute(
        mounted,
        null,
        'valdevra-ai-agent-development-platform',
        '/admin/ai-platform',
        'view=settings'
      )
    ).toBe('/admin/ai-platform?view=settings');
  });

  it('keeps Studio untouched when mutating root project out of context and cleans dangling links & failed installs across 3 projects', async () => {
    const adapter = new MemoryDataAdapter();
    const kernel = new ValdevraKernel({ adapter, disableBroadcast: true });
    const coreStub: ValdevraPlugin = {
      manifest: {
        id: 'valdevra-core-pro',
        name: 'Valdevra Core Pro',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'Valdevra',
        description: 'Core runtime module stub',
        isCoreModule: true,
        permissions: [],
      },
      onActivate: () => {},
    };
    kernel.registerPlugin(coreStub);
    kernel.registerPlugin(makeTestPlugin('iso-shared-plugin'));
    kernel.registerPlugin(makeTestPlugin('iso-alpha-only'));
    const failingPlugin: ValdevraPlugin = {
      manifest: {
        id: 'iso-fail-plugin',
        name: 'Iso Fail Plugin',
        version: '1.0.0',
        apiVersion: API_VERSION,
        author: 'QA',
        description: 'Always throws on activation',
        permissions: [],
      },
      onActivate: () => {
        throw new Error('boom during activation');
      },
    };
    kernel.registerPlugin(failingPlugin);
    kernel.registerTheme(makeTestTheme('iso-theme-a'));
    kernel.registerTheme(makeTestTheme('iso-theme-b'));
    kernel.registerTheme(makeTestTheme('iso-theme-c'));
    await kernel.boot();

    const rootId = kernel.getSnapshot().rootProjectId;
    const pA = await kernel.createProject({ name: 'Iso A', slug: 'iso-a', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const pB = await kernel.createProject({ name: 'Iso B', slug: 'iso-b', blueprintId: 'corporate-website', domainStrategy: 'path' });
    const pC = await kernel.createProject({ name: 'Iso C', slug: 'iso-c', blueprintId: 'corporate-website', domainStrategy: 'path' });
    expect(pA.ok && pB.ok && pC.ok).toBe(true);
    if (!pA.ok || !pB.ok || !pC.ok) return;
    const projA = pA.project.id;
    const projB = pB.project.id;
    const projC = pC.project.id;

    // 1. Out-of-context root mutations from Studio (activeProjectContextId === null) must NOT mutate Studio working state
    const studioBeforePlugins = [...kernel.getSnapshot().enabledPlugins];
    const studioBeforeThemeCfg = structuredClone(kernel.getSnapshot().themeCustomizers['iso-theme-a'] ?? null);
    await kernel.activatePluginInProject(rootId, 'iso-alpha-only');
    await kernel.configurePluginInProject(rootId, 'iso-alpha-only', { endpoint: 'https://root.example' });
    await kernel.configureThemeInProject(rootId, 'iso-theme-a', { accent: '#112233' });
    expect(kernel.getSnapshot().activeProjectContextId).toBeNull();
    expect(kernel.getSnapshot().enabledPlugins).toEqual(studioBeforePlugins);
    expect(kernel.getSnapshot().pluginSettings['iso-alpha-only']).toBeUndefined();
    expect(kernel.getSnapshot().themeCustomizers['iso-theme-a'] ?? null).toEqual(studioBeforeThemeCfg);
    expect(kernel.getProjectState(rootId)!.enabledPlugins).toContain('iso-alpha-only');
    expect(kernel.getProjectPluginConfig(rootId, 'iso-alpha-only')).toEqual({ endpoint: 'https://root.example' });
    expect(kernel.getProjectThemeConfig(rootId, 'iso-theme-a')).toEqual({ accent: '#112233' });

    // 2. Transactional rollback on failed plugin activation removes newly-added plugin from installedPlugins too
    await kernel.switchProjectContext(projA);
    const failedRes = await kernel.activatePluginInProject(projA, 'iso-fail-plugin');
    expect(failedRes).toBe(false);
    expect(kernel.getProjectState(projA)!.enabledPlugins).not.toContain('iso-fail-plugin');
    expect(kernel.getProjectState(projA)!.installedPlugins).not.toContain('iso-fail-plugin');

    // 3. Configure independent themes, plugins, links, and demo config across A, B, and C
    await kernel.activateThemeInProject(projA, 'iso-theme-a');
    await kernel.activateThemeInProject(projB, 'iso-theme-b');
    await kernel.activateThemeInProject(projC, 'iso-theme-c');
    await kernel.activatePluginFromThemeInProject(projA, 'iso-theme-a', 'iso-shared-plugin');
    await kernel.activatePluginFromDashboardThemeInProject(projA, 'dashboard-classic-cms', 'iso-shared-plugin');
    await kernel.activatePluginFromThemeInProject(projB, 'iso-theme-b', 'iso-shared-plugin');
    await kernel.applyThemeDemoConfigInProject(
      projA,
      'iso-theme-a',
      { mode: 'alpha' },
      { 'iso-shared-plugin': { endpoint: 'https://alpha.example' } }
    );
    await kernel.applyThemeDemoConfigInProject(
      projB,
      'iso-theme-b',
      { mode: 'beta' },
      { 'iso-shared-plugin': { endpoint: 'https://beta.example' } }
    );

    expect(kernel.getProjectThemeConfig(projA, 'iso-theme-a')).toMatchObject({ mode: 'alpha' });
    expect(kernel.getProjectThemeConfig(projB, 'iso-theme-b')).toMatchObject({ mode: 'beta' });
    expect(kernel.getProjectPluginConfig(projA, 'iso-shared-plugin')).toEqual({ endpoint: 'https://alpha.example' });
    expect(kernel.getProjectPluginConfig(projB, 'iso-shared-plugin')).toEqual({ endpoint: 'https://beta.example' });
    expect(kernel.getProjectState(projC)!.enabledPlugins).not.toContain('iso-shared-plugin');

    // 4. Uninstalling plugin from A strips dangling theme/dashboard links in A only; B & C untouched
    await kernel.uninstallPluginFromProject(projA, 'iso-shared-plugin', { purgeData: true });
    expect(kernel.getProjectState(projA)!.themeLinkedPlugins?.['iso-theme-a'] ?? []).toEqual([]);
    expect(kernel.getProjectState(projA)!.dashboardThemeLinkedPlugins?.['dashboard-classic-cms'] ?? []).toEqual([]);
    expect(kernel.getProjectState(projB)!.enabledPlugins).toContain('iso-shared-plugin');
    expect(kernel.getProjectState(projB)!.themeLinkedPlugins?.['iso-theme-b']).toContain('iso-shared-plugin');
    expect(kernel.getProjectPluginConfig(projB, 'iso-shared-plugin')).toEqual({ endpoint: 'https://beta.example' });

    // 5. Uninstalling inactive theme from A cleans its config & links without touching active theme or B/C
    await kernel.installThemeInProject(projA, 'iso-theme-c');
    await kernel.activatePluginFromThemeInProject(projA, 'iso-theme-c', 'iso-alpha-only');
    await kernel.configureThemeInProject(projA, 'iso-theme-c', { temp: true });
    expect(await kernel.uninstallThemeFromProject(projA, 'iso-theme-a')).toBe(false); // active theme protected
    expect(await kernel.uninstallThemeFromProject(projA, 'iso-theme-c')).toBe(true);
    expect(kernel.getProjectThemeConfig(projA, 'iso-theme-c')).toEqual({});
    expect(kernel.getProjectState(projA)!.themeLinkedPlugins?.['iso-theme-c']).toBeUndefined();
    expect(kernel.getProjectState(projC)!.activeThemeId).toBe('iso-theme-c');
  });

  it('enforces auth-before-404, cross-project RBAC, and active-theme protection on server theme config/delete endpoints', async () => {
    const app = express();
    const authService = createStudioAuthService({ persistencePath: null });
    const store = mountStudioProjectRoutes(app, {
      primaryRootDomain: 'domain.com',
      persistencePath: null,
      authService,
    });
    const superSession = authService.issueSessionForUser('user-superadmin', 'superadmin');
    const devASession = authService.issueSessionForUser('user-dev-a', 'member');
    const superHeaders = { authorization: `Bearer ${superSession.token}` };
    const devAHeaders = { authorization: `Bearer ${devASession.token}` };

    // Unauthenticated GET config & DELETE theme return 401 before 404
    expect((await invokeExpress(app, 'GET', '/api/studio/projects/missing/themes/t1/config')).status).toBe(401);
    expect((await invokeExpress(app, 'DELETE', '/api/studio/projects/missing/themes/t1')).status).toBe(401);

    const createA = await invokeExpress(app, 'POST', '/api/studio/projects', { name: 'Srv A', slug: 'srv-a', blueprintId: 'corporate-website', domainStrategy: 'path' }, superHeaders);
    const createB = await invokeExpress(app, 'POST', '/api/studio/projects', { name: 'Srv B', slug: 'srv-b', blueprintId: 'corporate-website', domainStrategy: 'path' }, superHeaders);
    const projA = (createA.json.project as { id: string }).id;
    const projB = (createB.json.project as { id: string }).id;
    expect(store.getProjects().length).toBeGreaterThanOrEqual(3);

    // Grant developer access ONLY to Project A
    await invokeExpress(app, 'POST', `/api/studio/projects/${projA}/members`, { userId: 'user-dev-a', roleId: 'developer' }, superHeaders);

    // Cross-project RBAC: dev A cannot read/write/delete Project B themes
    expect((await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/themes/theme-shared/config`, undefined, devAHeaders)).status).toBe(403);
    expect((await invokeExpress(app, 'PUT', `/api/studio/projects/${projB}/themes/theme-shared/config`, { brand: 'Hack' }, devAHeaders)).status).toBe(403);
    expect((await invokeExpress(app, 'DELETE', `/api/studio/projects/${projB}/themes/theme-shared`, undefined, devAHeaders)).status).toBe(403);

    // Save independent configs for same themeId across A & B
    await invokeExpress(app, 'PUT', `/api/studio/projects/${projA}/themes/theme-shared/config`, { brand: 'Alpha' }, devAHeaders);
    await invokeExpress(app, 'PUT', `/api/studio/projects/${projB}/themes/theme-shared/config`, { brand: 'Beta' }, superHeaders);

    const cfgA = await invokeExpress(app, 'GET', `/api/studio/projects/${projA}/themes/theme-shared/config`, undefined, devAHeaders);
    const cfgB = await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/themes/theme-shared/config`, undefined, superHeaders);
    expect(cfgA.json.config).toEqual({ brand: 'Alpha' });
    expect(cfgB.json.config).toEqual({ brand: 'Beta' });

    // Active theme deletion blocked with 409
    await invokeExpress(app, 'PUT', `/api/studio/projects/${projA}/themes/theme-shared/activate`, {}, devAHeaders);
    const delActive = await invokeExpress(app, 'DELETE', `/api/studio/projects/${projA}/themes/theme-shared`, undefined, devAHeaders);
    expect(delActive.status).toBe(409);

    // Inactive theme deletion in B leaves A unchanged
    const delInactiveB = await invokeExpress(app, 'DELETE', `/api/studio/projects/${projB}/themes/theme-shared`, undefined, superHeaders);
    expect(delInactiveB.status).toBe(200);
    const cfgAAfter = await invokeExpress(app, 'GET', `/api/studio/projects/${projA}/themes/theme-shared/config`, undefined, devAHeaders);
    const cfgBAfter = await invokeExpress(app, 'GET', `/api/studio/projects/${projB}/themes/theme-shared/config`, undefined, superHeaders);
    expect(cfgAAfter.json.config).toEqual({ brand: 'Alpha' });
    expect(cfgBAfter.json.config).toEqual({});
  });
});
