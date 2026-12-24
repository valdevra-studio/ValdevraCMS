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
});
