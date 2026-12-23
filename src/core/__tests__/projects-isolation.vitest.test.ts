import { describe, expect, it } from 'vitest';
import express, { type Express } from 'express';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { ValdevraKernel } from '../kernel';
import { MemoryDataAdapter } from '../storage/adapter';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';

function createMockRequest(method: string, url: string, body?: unknown) {
  return {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0] || '/',
    query: {},
    params: {},
    headers: { 'content-type': 'application/json', host: 'domain.com' },
    body,
  };
}

async function invokeExpress(
  app: Express,
  method: string,
  url: string,
  body?: unknown
): Promise<{ status: number; json: Record<string, unknown> }> {
  const reqUrl = new URL(url, 'http://domain.com');
  const query: Record<string, string> = {};
  reqUrl.searchParams.forEach((v, k) => {
    query[k] = v;
  });
  const req = createMockRequest(method, reqUrl.pathname, body);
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

    // Rebooting same storage must never duplicate Default Project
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
      blueprintId: 'marketing-website',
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

    // Switch back to Root Project and verify Project B entry did not leak into Default Project
    await kernel.switchProjectContext(null);
    const rootEntries = kernel.getProjectState(DEFAULT_ROOT_PROJECT_ID)!.entries;
    const bEntries = kernel.getProjectState(projectB.id)!.entries;

    expect(rootEntries.length).toBe(initialRootCount);
    expect(rootEntries.some((e) => e.slug === '/exclusive-b')).toBe(false);
    expect(bEntries.some((e) => e.slug === '/exclusive-b')).toBe(true);

    // Frontend resolver sends / to Default Project and /client-microsite/exclusive-b to Project B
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

    // Now the newly promoted root is protected, and former Default Project can be deleted
    const newRootDelete = await kernel.deleteProject(second.project.id);
    expect(newRootDelete.code).toBe('ROOT_PROTECTED');

    const formerDelete = await kernel.deleteProject(DEFAULT_ROOT_PROJECT_ID);
    expect(formerDelete.ok).toBe(true);
    expect(kernel.getProjects().length).toBe(1);
    expect(kernel.getRootProject()?.id).toBe(second.project.id);
  });
});

describe('Studio Project API Routes (/api/studio/*)', () => {
  it('enforces HTTP 409 on active Root deletion and isolates /content per project', async () => {
    const app = express();
    mountStudioProjectRoutes(app, {
      primaryRootDomain: 'domain.com',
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

    // Attempting to delete active Root Project returns 409 Conflict
    const delRoot = await invokeExpress(app, 'DELETE', `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`);
    expect(delRoot.status).toBe(409);
    expect(delRoot.json.code).toBe('ROOT_PROTECTED');

    // Reserved slug rejected with 400
    const badSlug = await invokeExpress(app, 'POST', '/api/studio/projects', {
      name: 'Admin Hack',
      slug: 'admin',
      blueprintId: 'marketing-website',
    });
    expect(badSlug.status).toBe(400);

    // Create second project and verify content isolation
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

    // Reassign root and confirm former Default Project can then be deleted
    const swap = await invokeExpress(app, 'POST', `/api/studio/projects/${projectId}/set-root`);
    expect(swap.status).toBe(200);
    expect(swap.json.rootProjectId).toBe(projectId);

    const delFormer = await invokeExpress(app, 'DELETE', `/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}`);
    expect(delFormer.status).toBe(200);
  });
});
