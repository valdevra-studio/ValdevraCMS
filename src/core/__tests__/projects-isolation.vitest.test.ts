import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import express, { type Express } from 'express';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { ValdevraKernel } from '../kernel';
import { MemoryDataAdapter } from '../storage/adapter';
import { API_VERSION, type ValdevraTheme } from '@cmsvaldevra/sdk';
import { z } from '@/src/valdevra/zodCompat';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { createStudioAuthService } from '../../server/studioAuth';

function createTestTheme(id: string): ValdevraTheme {
  const EmptyComp = () => null;
  return {
    manifest: {
      id,
      name: `Theme ${id}`,
      version: '1.0.0',
      apiVersion: API_VERSION,
      author: 'Test',
      description: 'Test theme',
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
        accent: '#1d4ed8',
        accentText: '#ffffff',
      },
      typography: { displayFont: 'sans-serif', bodyFont: 'sans-serif', monoFont: 'monospace' },
      spacing: { containerMax: '1120px', sectionGap: '2rem' },
      radii: { card: '0.5rem', button: '0.375rem' },
    },
    customizerSchema: z.object({ accentColor: z.string() }),
    customizerDefaults: { accentColor: '#1d4ed8' },
    templates: {
      Shell: EmptyComp,
      Home: EmptyComp,
      Single: EmptyComp,
      Page: EmptyComp,
      Archive: EmptyComp,
      NotFound: EmptyComp,
    },
  };
}

function createMockRequest(
  method: string,
  url: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
) {
  return {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0] || '/',
    query: {},
    params: {},
    headers: { 'content-type': 'application/json', host: 'domain.com', ...(extraHeaders ?? {}) },
    body,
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
  const req = createMockRequest(method, reqUrl.pathname, body, headers);
  req.query = query;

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
    const handler = app as unknown as (
      rq: unknown,
      rs: unknown,
      next: (err?: unknown) => void
    ) => void;
    handler(req, res, (err) => {
      if (err) {
        resolve({ status: 500, json: { error: String(err) } });
      } else {
        resolve({ status: 404, json: { error: 'Not found' } });
      }
    });
  });
}

describe('Studio Root Project & Content Isolation (Kernel)', () => {
  it('auto-creates Default Root Project on boot and migrates root content idempotently', async () => {
    const adapter = new MemoryDataAdapter();
    const kernel = new ValdevraKernel({ adapter, disableBroadcast: true });
    await kernel.boot();

    const snap1 = kernel.getSnapshot();
    expect(snap1.projects.length).toBe(1);
    expect(snap1.rootProjectId).toBe(DEFAULT_ROOT_PROJECT_ID);
    expect(snap1.projects[0]?.isRootProject).toBe(true);
    expect(snap1.projectData[DEFAULT_ROOT_PROJECT_ID]).toBeDefined();
    expect(snap1.projectData[DEFAULT_ROOT_PROJECT_ID]?.entries.length).toBe(snap1.entries.length);

    const kernel2 = new ValdevraKernel({ adapter, disableBroadcast: true });
    await kernel2.boot();
    expect(kernel2.getSnapshot().projects.length).toBe(1);
    expect(kernel2.getSnapshot().rootProjectId).toBe(DEFAULT_ROOT_PROJECT_ID);
  });

  it('isolates content changes between projects and preserves Default Project', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();

    const initialRootCount = kernel.getProjectState(DEFAULT_ROOT_PROJECT_ID)!.entries.length;
    const created = await kernel.createProject({
      name: 'Client Microsite',
      slug: 'client-microsite',
      blueprintId: 'corporate-website',
      domainStrategy: 'path',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const projectB = created.project;
    await kernel.switchProjectContext(projectB.id);
    const createdEntry = await kernel.saveEntry({
      typeId: 'page',
      title: 'Project B Exclusive Page',
      slug: '/exclusive-b',
      status: 'published',
      fields: { excerpt: 'Only in project B' },
      blocks: [],
    });
    expect(createdEntry).toBeDefined();

    await kernel.switchProjectContext(null);
    const rootEntries = kernel.getProjectState(DEFAULT_ROOT_PROJECT_ID)!.entries;
    const bEntries = kernel.getProjectState(projectB.id)!.entries;

    expect(rootEntries.length).toBe(initialRootCount);
    expect(rootEntries.some((e) => e.slug === '/exclusive-b')).toBe(false);
    expect(bEntries.some((e) => e.slug === '/exclusive-b')).toBe(true);

    expect(kernel.resolveFrontendRoute('/', 'domain.com').projectId).toBe(DEFAULT_ROOT_PROJECT_ID);
    const resolvedB = kernel.resolveFrontendRoute('/client-microsite/exclusive-b', 'domain.com');
    expect(resolvedB.kind).toBe('path-project');
    expect(resolvedB.projectId).toBe(projectB.id);
    expect(resolvedB.projectPath).toBe('/exclusive-b');
  });

  it('blocks deletion and archiving of active Root Project until replaced', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();

    const blockedDelete = await kernel.deleteProject(DEFAULT_ROOT_PROJECT_ID);
    expect(blockedDelete.ok).toBe(false);
    expect(blockedDelete.code).toBe('ROOT_PROTECTED');

    const blockedArchive = await kernel.archiveProject(DEFAULT_ROOT_PROJECT_ID);
    expect(blockedArchive.ok).toBe(false);
    expect(blockedArchive.code).toBe('ROOT_PROTECTED');

    const second = await kernel.createProject({
      name: 'Replacement Site',
      slug: 'replacement-site',
      blueprintId: 'editorial-review',
      domainStrategy: 'path',
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    const swap = await kernel.setRootProject(second.project.id);
    expect(swap.ok).toBe(true);
    expect(kernel.getRootProject()?.id).toBe(second.project.id);
    expect(kernel.resolveFrontendRoute('/', 'domain.com').projectId).toBe(second.project.id);

    const newRootDelete = await kernel.deleteProject(second.project.id);
    expect(newRootDelete.code).toBe('ROOT_PROTECTED');

    const formerDelete = await kernel.deleteProject(DEFAULT_ROOT_PROJECT_ID);
    expect(formerDelete.ok).toBe(true);
    expect(kernel.getProjects().length).toBe(1);
    expect(kernel.getRootProject()?.id).toBe(second.project.id);
  });

  it('blocks domain takeover, defaults DNS records to unverified, reports honest external deployments, and guards env vars', async () => {
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();

    const pA = await kernel.createProject({
      name: 'Alpha App',
      slug: 'alpha-app',
      blueprintId: 'corporate-website',
      hostingProvider: 'vps',
      domainStrategy: 'path',
    });
    const pB = await kernel.createProject({
      name: 'Beta App',
      slug: 'beta-app',
      blueprintId: 'blog-minimal',
      domainStrategy: 'path',
    });
    expect(pA.ok && pB.ok).toBe(true);
    if (!pA.ok || !pB.ok) return;

    // Initial deployment targeting unconfigured VPS must be pending-external
    const initDep = kernel.getSnapshot().projectDeployments?.[pA.project.id]?.[0];
    expect(initDep?.status).toBe('pending-external');
    expect(initDep?.executionMode).toBe('external-unconfigured');

    // Global domain conflict blocked
    const domA = await kernel.addProjectDomain(pA.project.id, { hostname: 'shared.acme.test', strategy: 'custom' });
    expect(domA.ok).toBe(true);
    const domConflict = await kernel.addProjectDomain(pB.project.id, { hostname: 'shared.acme.test', strategy: 'custom' });
    expect(domConflict.ok).toBe(false);
    expect(domConflict.code).toBe('DOMAIN_CONFLICT');

    // New DNS record defaults to unverified (never fabricated as propagated)
    await kernel.addProjectDnsRecord(pA.project.id, {
      domainId: 'dom-1',
      type: 'TXT',
      name: '_valdevra-verify',
      value: 'token-123',
    });
    expect(kernel.getSnapshot().projectDnsRecords?.[pA.project.id]?.[0]?.status).toBe('unverified');

    // Before registering the active theme in bare runtime, preflight honestly fails
    const failedDep = await kernel.triggerProjectDeployment(pA.project.id, 'staging');
    expect(failedDep?.status).toBe('failed');
    expect(failedDep?.steps.some((s) => s.status === 'error' && s.label.includes('Verify active theme'))).toBe(true);

    // Once the active theme is registered in runtime (as in app bootstrap), VPS deploy stays pending-external
    kernel.registerTheme(createTestTheme('valdevra-editorial-pro'));
    const vpsDep = await kernel.triggerProjectDeployment(pA.project.id, 'staging');
    expect(vpsDep?.status).toBe('pending-external');
    expect(vpsDep?.executionMode).toBe('external-unconfigured');

    // Public env var guardrail rejects secret-like names
    const badVar = await kernel.updateProjectEnvVar(pA.project.id, 'production', 'API_SECRET', 'oops');
    expect(badVar.ok).toBe(false);
    const goodVar = await kernel.updateProjectEnvVar(pA.project.id, 'production', 'PUBLIC_SITE_MODE', 'live');
    expect(goodVar.ok).toBe(true);

    // Custom reusable blueprint saving & duplicate-name numbering
    const bp1 = await kernel.saveProjectAsBlueprint(pA.project.id, { name: 'Alpha Template' });
    expect(bp1.ok).toBe(true);
    if (bp1.ok) {
      expect(bp1.blueprint.id).toBe('custom-alpha-template');
      expect(bp1.blueprint.defaultIsolation).toBe(pA.project.isolationStrategy);
    }
    const bp2 = await kernel.saveProjectAsBlueprint(pA.project.id, { name: 'Alpha Template' });
    expect(bp2.ok).toBe(true);
    if (bp2.ok) {
      expect(bp2.blueprint.id).toBe('custom-alpha-template-2');
    }
    expect((kernel.getSnapshot().customBlueprints ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe('Studio Project API Routes (/api/studio/*)', () => {
  it('enforces HTTP 409 on active Root deletion and isolates /content per project', async () => {
    const app = express();
    mountStudioProjectRoutes(app, {
      primaryRootDomain: 'domain.com',
      persistencePath: null,
      getKernel: () => ({
        getSnapshot: () => ({
          entries: [{ id: 'e-1', typeId: 'page', title: 'Home', slug: '/', status: 'published' }],
          activeThemeId: 'valdevra-core-theme',
          enabledPlugins: ['valdevra-core-pro'],
          siteSettings: { siteTitle: 'Root Seed', tagline: 'Root' },
        }),
      }),
    });

    const listRes = await invokeExpress(app, 'GET', '/api/studio/projects');
    expect(listRes.status).toBe(200);
    expect((listRes.json.projects as unknown[]).length).toBe(1);

    const delRoot = await invokeExpress(app, 'DELETE', `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`);
    expect(delRoot.status).toBe(409);
    expect(delRoot.json.code).toBe('ROOT_PROTECTED');

    const badSlug = await invokeExpress(app, 'POST', '/api/studio/projects', {
      name: 'Admin Hack',
      slug: 'admin',
      blueprintId: 'corporate-website',
    });
    expect(badSlug.status).toBe(400);

    const created = await invokeExpress(app, 'POST', '/api/studio/projects', {
      name: 'SaaS App',
      slug: 'saas-app',
      blueprintId: 'saas-application',
      domainStrategy: 'path',
    });
    expect(created.status).toBe(201);
    const projectId = (created.json.project as { id: string }).id;

    const addContent = await invokeExpress(app, 'POST', `/api/studio/projects/${projectId}/content`, {
      title: 'Dashboard Guide',
      slug: '/guide',
      status: 'published',
    });
    expect(addContent.status).toBe(201);

    const rootContent = await invokeExpress(app, 'GET', `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/content`);
    const saasContent = await invokeExpress(app, 'GET', `/api/studio/projects/${projectId}/content`);
    expect((rootContent.json.entries as Array<{ slug: string }>).some((e) => e.slug === '/guide')).toBe(false);
    expect((saasContent.json.entries as Array<{ slug: string }>).some((e) => e.slug === '/guide')).toBe(true);

    const swap = await invokeExpress(app, 'POST', `/api/studio/projects/${projectId}/set-root`);
    expect(swap.status).toBe(200);
    expect(swap.json.rootProjectId).toBe(projectId);

    const delFormer = await invokeExpress(app, 'DELETE', `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`);
    expect(delFormer.status).toBe(200);
  });

  it('persists projects across restarts, enforces server RBAC, hashes API keys, and performs real TXT checks honestly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-studio-'));
    const storePath = path.join(tmpDir, 'studio-projects.json');
    try {
      const app1 = express();
      mountStudioProjectRoutes(app1, {
        primaryRootDomain: 'domain.com',
        persistencePath: storePath,
        resolveTxtFn: async (host) => {
          if (host === '_valdevra-verify.verified.acme.test') {
            return [['valdevra-verify-custom-site']];
          }
          return [];
        },
      });

      const created = await invokeExpress(app1, 'POST', '/api/studio/projects', {
        name: 'Custom Site',
        slug: 'custom-site',
        blueprintId: 'corporate-website',
        domainStrategy: 'custom',
        hostname: 'verified.acme.test',
      });
      expect(created.status).toBe(201);
      const proj = created.json.project as { id: string; domains: Array<{ id: string }> };
      const domainId = proj.domains[0]!.id;

      // Assign viewer member and verify server RBAC blocks unauthorized mutation / cross-project read
      const addMember = await invokeExpress(app1, 'POST', `/api/studio/projects/${proj.id}/members`, {
        userId: 'user-viewer-1',
        roleId: 'viewer',
      });
      expect(addMember.status).toBe(200);

      const viewerRead = await invokeExpress(
        app1,
        'GET',
        `/api/studio/projects/${proj.id}/content`,
        undefined,
        { 'x-valdevra-actor': 'user-viewer-1' }
      );
      expect(viewerRead.status).toBe(200);

      const viewerWriteBlocked = await invokeExpress(
        app1,
        'POST',
        `/api/studio/projects/${proj.id}/content`,
        { title: 'Blocked' },
        { 'x-valdevra-actor': 'user-viewer-1' }
      );
      expect(viewerWriteBlocked.status).toBe(403);

      const crossProjectBlocked = await invokeExpress(
        app1,
        'GET',
        `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/content`,
        undefined,
        { 'x-valdevra-actor': 'user-viewer-1' }
      );
      expect(crossProjectBlocked.status).toBe(403);

      // Verify DNS TXT honesty: matching token verifies ownership but leaves SSL pending
      const dnsOk = await invokeExpress(
        app1,
        'POST',
        `/api/studio/projects/${proj.id}/domains/${domainId}/verify`
      );
      expect(dnsOk.status).toBe(200);
      expect(dnsOk.json.verified).toBe(true);
      expect(dnsOk.json.sslStatus).toBe('pending');

      // API key returned once, never stored in plaintext on disk
      const keyRes = await invokeExpress(app1, 'POST', `/api/studio/projects/${proj.id}/api-keys`, {
        name: 'Frontend Token',
      });
      expect(keyRes.status).toBe(201);
      const plainToken = keyRes.json.plainToken as string;
      const diskJson = fs.readFileSync(storePath, 'utf-8');
      expect(diskJson.includes(plainToken)).toBe(false);

      // Restart into a second Express instance reading the same file
      const app2 = express();
      mountStudioProjectRoutes(app2, {
        primaryRootDomain: 'domain.com',
        persistencePath: storePath,
        resolveTxtFn: async () => [],
      });
      const afterRestart = await invokeExpress(app2, 'GET', `/api/studio/projects/${proj.id}`);
      expect(afterRestart.status).toBe(200);
      expect((afterRestart.json.members as Array<{ userId: string }>).some((m) => m.userId === 'user-viewer-1')).toBe(true);

      const health = await invokeExpress(app2, 'GET', `/api/studio/projects/${proj.id}/health`);
      expect(health.status).toBe(200);
      expect((health.json.externalProbes as { sslMonitoring: string }).sslMonitoring).toBe('unconfigured');

      // Mismatched TXT lookup resets verified honestly
      const dnsFail = await invokeExpress(
        app2,
        'POST',
        `/api/studio/projects/${proj.id}/domains/${domainId}/verify`
      );
      expect(dnsFail.status).toBe(200);
      expect(dnsFail.json.verified).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('requires authentication before checking project existence to avoid ID enumeration', async () => {
    const authService = createStudioAuthService({ persistencePath: null });
    const app = express();
    mountStudioProjectRoutes(app, {
      primaryRootDomain: 'domain.com',
      persistencePath: null,
      authService,
    });

    const unauthMissing = await invokeExpress(app, 'GET', '/api/studio/projects/does-not-exist');
    expect(unauthMissing.status).toBe(401);

    const unauthContent = await invokeExpress(app, 'GET', '/api/studio/projects/does-not-exist/content');
    expect(unauthContent.status).toBe(401);

    const unauthHealth = await invokeExpress(app, 'GET', '/api/studio/projects/does-not-exist/health');
    expect(unauthHealth.status).toBe(401);

    const unauthPatch = await invokeExpress(app, 'PATCH', '/api/studio/projects/does-not-exist', { name: 'Nope' });
    expect(unauthPatch.status).toBe(401);

    const session = authService.issueSessionForUser('user-superadmin', 'superadmin');
    const authMissing = await invokeExpress(
      app,
      'GET',
      '/api/studio/projects/does-not-exist',
      undefined,
      { authorization: `Bearer ${session.token}` }
    );
    expect(authMissing.status).toBe(404);
  });
});
