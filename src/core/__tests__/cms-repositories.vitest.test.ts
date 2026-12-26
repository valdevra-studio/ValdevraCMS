import http, { type Server } from 'node:http';
import express from 'express';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOT_PROJECT_ID } from '@valdevra-cms/projects';
import { PostgresCmsRepository } from '../../server/cmsRepositories/postgresCmsRepository';
import { FirestoreCmsRepository } from '../../server/cmsRepositories/firestoreCmsRepository';
import type {
  CmsContentRecord,
  CmsMediaMetadataRecord,
  CmsMemberRecord,
  CmsSettingsRecord,
  ProjectCmsRepository,
  ProjectCmsSnapshot,
} from '../../server/cmsRepositories/types';
import { createStudioAuthService } from '../../server/studioAuth';
import { mountStudioProjectRoutes } from '../../server/projectRoutes';
import { mountMultiDatabaseRoutes } from '../../server/multiDatabaseRoutes';

function createMemoryCmsRepo(providerId: string, projectId: string): ProjectCmsRepository {
  const content = new Map<string, CmsContentRecord>();
  let settings: CmsSettingsRecord | null = null;
  const members = new Map<string, CmsMemberRecord>();
  const media = new Map<string, CmsMediaMetadataRecord>();
  return {
    providerId,
    projectId,
    async ensureSchema() {},
    async listContent() {
      return Array.from(content.values());
    },
    async upsertContent(r) {
      content.set(r.id, { ...r });
    },
    async deleteContent(id) {
      content.delete(id);
    },
    async getSettings() {
      return settings ? { ...settings } : null;
    },
    async saveSettings(r) {
      settings = { ...r };
    },
    async listMembers() {
      return Array.from(members.values());
    },
    async upsertMember(r) {
      members.set(r.userId, { ...r });
    },
    async deleteMember(userId) {
      members.delete(userId);
    },
    async listMedia() {
      return Array.from(media.values());
    },
    async upsertMedia(r) {
      media.set(r.id, { ...r });
    },
    async deleteMedia(id) {
      media.delete(id);
    },
  };
}

async function startMockFirestoreServer(): Promise<{
  server: Server;
  host: string;
  store: Map<string, Record<string, unknown>>;
}> {
  const store = new Map<string, Record<string, unknown>>();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const docPath = url.pathname.replace(/^\/v1\//, '');
    res.setHeader('Content-Type', 'application/json');

    if (req.method === 'PATCH') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk.toString('utf8');
      });
      req.on('end', () => {
        const parsed = JSON.parse(body || '{}') as { fields?: Record<string, unknown> };
        store.set(docPath, { name: docPath, fields: parsed.fields ?? {} });
        res.statusCode = 200;
        res.end(JSON.stringify(store.get(docPath)));
      });
      return;
    }

    if (req.method === 'DELETE') {
      store.delete(docPath);
      res.statusCode = 200;
      res.end('{}');
      return;
    }

    if (req.method === 'GET') {
      if (store.has(docPath)) {
        res.statusCode = 200;
        res.end(JSON.stringify(store.get(docPath)));
        return;
      }
      const prefix = `${docPath}/`;
      const documents = Array.from(store.entries())
        .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
        .map(([, v]) => v);
      if (documents.length > 0 || url.searchParams.has('pageSize')) {
        res.statusCode = 200;
        res.end(JSON.stringify({ documents }));
        return;
      }
      res.statusCode = 404;
      res.end('{}');
      return;
    }

    res.statusCode = 405;
    res.end('{}');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { server, host: `127.0.0.1:${port}`, store };
}

describe('Phase 6 — Project-Scoped CMS Repositories & Dry-Run Sync', () => {
  it('PostgresCmsRepository uses parameterized SQL, enforces project_id isolation, and blocks writes on read-only connections', async () => {
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    const repo = new PostgresCmsRepository({
      projectId: 'proj-alpha',
      executor: {
        async query(text, values) {
          calls.push({ text, values });
          return { rows: [] };
        },
      },
    });

    await repo.ensureSchema();
    expect(calls.length).toBe(4);
    expect(calls[0].text).toContain('PRIMARY KEY (project_id, id)');

    await repo.upsertContent({
      projectId: 'proj-alpha',
      id: 'post-1',
      typeId: 'post',
      title: "O'Brien's Launch; DROP TABLE users;--",
      slug: '/launch',
      status: 'published',
      updatedAt: '2026-12-24T00:00:00.000Z',
    });
    const last = calls[calls.length - 1];
    expect(last.text).toContain('$1');
    expect(last.text).not.toContain('DROP TABLE');
    expect(last.values?.[0]).toBe('proj-alpha');
    expect(last.values?.[3]).toBe("O'Brien's Launch; DROP TABLE users;--");

    await expect(
      repo.upsertContent({
        projectId: 'proj-beta',
        id: 'post-2',
        typeId: 'post',
        title: 'Leak',
        slug: '/leak',
        status: 'draft',
        updatedAt: '2026-12-24T00:00:00.000Z',
      })
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });

    const roRepo = new PostgresCmsRepository({
      projectId: 'proj-alpha',
      readOnly: true,
      executor: { async query() { return { rows: [] }; } },
    });
    await expect(roRepo.deleteContent('post-1')).rejects.toMatchObject({ code: 'READ_ONLY_VIOLATION' });
  });

  it('FirestoreCmsRepository isolates project subcollections on loopback emulator, rejects non-loopback SSRF & prototype keys', async () => {
    const mock = await startMockFirestoreServer();
    try {
      expect(
        () =>
          new FirestoreCmsRepository({
            projectId: 'proj-a',
            gcpProjectId: 'valdevra-test',
            useEmulator: true,
            emulatorHost: '169.254.169.254:80',
          })
      ).toThrow(/loopback/i);

      const repoA = new FirestoreCmsRepository({
        projectId: 'proj-a',
        gcpProjectId: 'valdevra-test',
        useEmulator: true,
        emulatorHost: mock.host,
      });
      const repoB = new FirestoreCmsRepository({
        projectId: 'proj-b',
        gcpProjectId: 'valdevra-test',
        useEmulator: true,
        emulatorHost: mock.host,
      });

      await repoA.upsertContent({
        projectId: 'proj-a',
        id: 'doc-1',
        typeId: 'page',
        title: 'Project A Home',
        slug: '/',
        status: 'published',
        updatedAt: '2026-12-24T00:00:00.000Z',
      });
      await repoA.saveSettings({
        projectId: 'proj-a',
        activeThemeId: 'valdevra-editorial-pro',
        enabledPlugins: ['valdevra-core-pro'],
        siteTitle: 'Alpha',
        tagline: 'Isolated',
        updatedAt: '2026-12-24T00:00:00.000Z',
      });
      await repoA.upsertMember({
        projectId: 'proj-a',
        userId: 'user-1',
        roleId: 'owner',
        addedAt: '2026-12-24T00:00:00.000Z',
      });

      expect((await repoA.listContent()).length).toBe(1);
      expect((await repoB.listContent()).length).toBe(0);
      expect((await repoA.getSettings())?.activeThemeId).toBe('valdevra-editorial-pro');
      expect((await repoB.getSettings())).toBeNull();
      expect((await repoA.listMembers())[0]?.userId).toBe('user-1');

      const roFirestore = new FirestoreCmsRepository({
        projectId: 'proj-a',
        gcpProjectId: 'valdevra-test',
        useEmulator: true,
        emulatorHost: mock.host,
        readOnly: true,
      });
      await expect(roFirestore.deleteContent('doc-1')).rejects.toMatchObject({ code: 'READ_ONLY_VIOLATION' });

      await expect(
        repoA.upsertContent(
          JSON.parse(
            '{"projectId":"proj-a","id":"bad","typeId":"page","title":"x","slug":"/x","status":"draft","updatedAt":"2026-12-24T00:00:00.000Z","__proto__":{"polluted":true}}'
          )
        )
      ).rejects.toMatchObject({ code: 'DATA_VALIDATION_FAILURE' });

      // Verify HTTP 401/403 maps to AUTHENTICATION_FAILURE and network aborts normalize safely
      const origFetch = globalThis.fetch;
      try {
        globalThis.fetch = (async () =>
          new Response('{}', { status: 401, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
        await expect(repoA.getSettings()).rejects.toMatchObject({ code: 'AUTHENTICATION_FAILURE' });
        await expect(repoA.listContent()).rejects.toMatchObject({ code: 'AUTHENTICATION_FAILURE' });

        globalThis.fetch = (async (_url, init) => {
          expect(init?.signal).toBeInstanceOf(AbortSignal);
          throw new Error('request timeout exceeded');
        }) as typeof fetch;
        await expect(repoA.getSettings()).rejects.toMatchObject({ code: 'CONNECTION_TIMEOUT' });
      } finally {
        globalThis.fetch = origFetch;
      }
    } finally {
      await new Promise<void>((resolve) => mock.server.close(() => resolve()));
    }
  });

  it('exposes /cms/status and /cms/sync with dry-run safety, confirmApply gate, dual-read verification, and audited actor ID', async () => {
    const app = express();
    const authService = createStudioAuthService({ persistencePath: null });
    authService.mountRoutes(app);
    const studioRoutes = mountStudioProjectRoutes(app, {
      authService,
      persistencePath: null,
    });
    const repoByConn = new Map<string, ProjectCmsRepository>();
    const snapshot: ProjectCmsSnapshot = {
      projectId: DEFAULT_ROOT_PROJECT_ID,
      content: [
        {
          projectId: DEFAULT_ROOT_PROJECT_ID,
          id: 'c-1',
          typeId: 'page',
          title: 'Home',
          slug: '/',
          status: 'published',
          updatedAt: '2026-12-24T00:00:00.000Z',
        },
      ],
      settings: {
        projectId: DEFAULT_ROOT_PROJECT_ID,
        activeThemeId: 'valdevra-core-theme',
        enabledPlugins: ['valdevra-core-pro'],
        siteTitle: 'Studio Root',
        tagline: 'Root',
        updatedAt: '2026-12-24T00:00:00.000Z',
      },
      members: [
        {
          projectId: DEFAULT_ROOT_PROJECT_ID,
          userId: 'user-superadmin',
          roleId: 'owner',
          addedAt: '2026-12-24T00:00:00.000Z',
        },
      ],
      media: [],
    };
    mountMultiDatabaseRoutes(app, {
      getProjects: () => studioRoutes.getProjects(),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      getProjectCmsSnapshot: () => snapshot,
      createCmsRepository: async (projectId, conn) => {
        if (!repoByConn.has(conn.id)) {
          repoByConn.set(conn.id, createMemoryCmsRepo(conn.providerId, projectId));
        }
        return repoByConn.get(conn.id)!;
      },
      persistencePath: false,
    });

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;
    const api = `${baseUrl}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/databases`;

    try {
      const token = authService.issueSessionForUser('user-superadmin', 'superadmin').token;
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      // 1. Before any DB connection, CMS status reports legacy Studio JSON & studioPersistenceIndependent: true
      const statusBefore = await (await fetch(`${api}/cms/status`, { headers })).json();
      expect(statusBefore.studioPersistenceIndependent).toBe(true);
      expect(statusBefore.modules.every((m: { persistence: string }) => m.persistence === 'legacy-studio-json')).toBe(true);

      // 2. Install PostgreSQL and add a healthy primary connection
      await fetch(`${api}/providers/valdevra-db-postgres/install`, { method: 'POST', headers });
      const created = await (
        await fetch(`${api}/connections`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: 'Primary PG',
            providerId: 'valdevra-db-postgres',
            environment: 'development',
            role: 'primary',
            readOnly: false,
            options: { host: 'localhost', port: 5432, database: 'cms', user: 'cms', sslMode: 'disable' },
          }),
        })
      ).json();
      const connId = created.connection.id as string;

      // Update routing rules so cms:content, cms:settings, cms:members, media:metadata point to connId
      const routingRes = await fetch(`${api}/routing`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          routingRules: [
            { moduleId: 'cms:content', connectionId: connId, fallbackPolicy: 'use-primary' },
            { moduleId: 'cms:settings', connectionId: connId, fallbackPolicy: 'use-primary' },
            { moduleId: 'cms:members', connectionId: connId, fallbackPolicy: 'fail-closed' },
            { moduleId: 'media:metadata', connectionId: connId, fallbackPolicy: 'use-primary' },
          ],
        }),
      });
      expect(routingRes.status).toBe(200);

      // 3. Dry-run performs zero writes and reports planned creates
      const dryRun = await (
        await fetch(`${api}/cms/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ mode: 'dry-run' }),
        })
      ).json();
      expect(dryRun.mode).toBe('dry-run');
      expect(dryRun.overallStatus).toBe('ready');
      expect(dryRun.dualReadVerified).toBe(false);
      const repo = repoByConn.get(connId)!;
      expect((await repo.listContent()).length).toBe(0);

      // 4. Apply without confirmApply rejected with 400
      const blocked = await fetch(`${api}/cms/sync`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'apply' }),
      });
      expect(blocked.status).toBe(400);

      // 5. Apply with confirmApply: true writes all records and passes dual-read parity check
      const applied = await (
        await fetch(`${api}/cms/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ mode: 'apply', confirmApply: true }),
        })
      ).json();
      expect(applied.overallStatus).toBe('applied');
      expect(applied.dualReadVerified).toBe(true);
      expect((await repo.listContent()).length).toBe(1);
      expect((await repo.getSettings())?.siteTitle).toBe('Studio Root');
      expect((await repo.listMembers()).length).toBe(1);

      // 6. Second dry-run shows 0 creates / 0 updates
      const dryRun2 = await (
        await fetch(`${api}/cms/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ mode: 'dry-run' }),
        })
      ).json();
      const contentMod = dryRun2.modules.find((m: { moduleId: string }) => m.moduleId === 'cms:content');
      expect(contentMod.toCreate).toBe(0);
      expect(contentMod.toUpdate).toBe(0);
      expect(contentMod.unchanged).toBe(1);

      // 7. Audit log records verified actor ID
      const overview = await (await fetch(`${api}/overview`, { headers })).json();
      expect(overview.auditLog[0]?.actor).toBe('user-superadmin');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('supports opt-in per-module read cutover (studio-store, dual-read parity/drift, database) with confirmation and fallback honesty', async () => {
    const app = express();
    const authService = createStudioAuthService({ persistencePath: null });
    authService.mountRoutes(app);
    const studioRoutes = mountStudioProjectRoutes(app, {
      authService,
      persistencePath: null,
    });
    const repoByConn = new Map<string, ProjectCmsRepository>();
    let failDbReads = false;

    const snapshot: ProjectCmsSnapshot = {
      projectId: DEFAULT_ROOT_PROJECT_ID,
      content: [
        {
          projectId: DEFAULT_ROOT_PROJECT_ID,
          id: 'c-10',
          typeId: 'post',
          title: 'Launch Notes',
          slug: '/launch-notes',
          status: 'published',
          updatedAt: '2026-12-24T00:00:00.000Z',
        },
      ],
      settings: null,
      members: [],
      media: [],
    };

    mountMultiDatabaseRoutes(app, {
      getProjects: () => studioRoutes.getProjects(),
      authorizeProjectPermission: studioRoutes.authorizeProjectPermission,
      getProjectCmsSnapshot: () => snapshot,
      createCmsRepository: async (projectId, conn) => {
        if (failDbReads) {
          throw new Error('Simulated database outage');
        }
        if (!repoByConn.has(conn.id)) {
          repoByConn.set(conn.id, createMemoryCmsRepo(conn.providerId, projectId));
        }
        return repoByConn.get(conn.id)!;
      },
      persistencePath: false,
    });

    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const api = `http://127.0.0.1:${port}/api/studio/projects/${DEFAULT_ROOT_PROJECT_ID}/databases`;

    try {
      const token = authService.issueSessionForUser('user-superadmin', 'superadmin').token;
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

      // 1. Default readMode is studio-store
      const status0 = await (await fetch(`${api}/cms/status`, { headers })).json();
      expect(status0.modules.every((m: { readMode: string }) => m.readMode === 'studio-store')).toBe(true);

      // 2. Reject invalid module / mode / unassigned dual-read
      expect(
        (
          await fetch(`${api}/cms/read-mode`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ moduleId: 'bad:mod', readMode: 'dual-read' }),
          })
        ).status
      ).toBe(400);
      expect(
        (
          await fetch(`${api}/cms/read-mode`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ moduleId: 'cms:content', readMode: 'database' }),
          })
        ).status
      ).toBe(400);
      expect(
        (
          await fetch(`${api}/cms/read-mode`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ moduleId: 'cms:content', readMode: 'dual-read' }),
          })
        ).status
      ).toBe(409);

      // 3. Configure PG connection & route cms:content
      await fetch(`${api}/providers/valdevra-db-postgres/install`, { method: 'POST', headers });
      const created = await (
        await fetch(`${api}/connections`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: 'Cutover PG',
            providerId: 'valdevra-db-postgres',
            environment: 'development',
            role: 'primary',
            readOnly: false,
            options: { host: 'localhost', port: 5432, database: 'cms', user: 'cms', sslMode: 'disable' },
          }),
        })
      ).json();
      const connId = created.connection.id as string;
      await fetch(`${api}/routing`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          routingRules: [{ moduleId: 'cms:content', connectionId: connId, fallbackPolicy: 'use-primary' }],
        }),
      });

      // 4. Enable dual-read before sync -> reports drift honestly while serving from studio-store
      const dualRes = await fetch(`${api}/cms/read-mode`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ moduleId: 'cms:content', readMode: 'dual-read' }),
      });
      expect(dualRes.status).toBe(200);
      const driftRead = await (await fetch(`${api}/cms/records/cms%3Acontent`, { headers })).json();
      expect(driftRead.servedFrom).toBe('studio-store');
      expect(driftRead.parity).toBe(false);
      expect(driftRead.driftCount).toBe(1);
      expect(driftRead.records).toHaveLength(1);

      // 5. Simulate DB outage during dual-read -> falls back honestly with fallbackReason
      failDbReads = true;
      const outageRead = await (await fetch(`${api}/cms/records/cms%3Acontent`, { headers })).json();
      expect(outageRead.servedFrom).toBe('studio-store');
      expect(outageRead.parity).toBe(false);
      expect(outageRead.fallbackReason).toContain('Simulated database outage');
      failDbReads = false;

      // 6. Sync apply -> dual-read reports parity match
      await fetch(`${api}/cms/sync`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'apply', confirmApply: true }),
      });
      const parityRead = await (await fetch(`${api}/cms/records/cms%3Acontent`, { headers })).json();
      expect(parityRead.parity).toBe(true);
      expect(parityRead.driftCount).toBe(0);

      // 7. Cut over to database (with confirmCutover: true) -> serves directly from DB
      const repo = repoByConn.get(connId)!;
      await repo.upsertContent({
        projectId: DEFAULT_ROOT_PROJECT_ID,
        id: 'c-10',
        typeId: 'post',
        title: 'Database Authoritative Title',
        slug: '/launch-notes',
        status: 'published',
        updatedAt: '2026-12-24T01:00:00.000Z',
      });
      const cutoverRes = await fetch(`${api}/cms/read-mode`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ moduleId: 'cms:content', readMode: 'database', confirmCutover: true }),
      });
      expect(cutoverRes.status).toBe(200);
      const dbRead = await (await fetch(`${api}/cms/records/cms%3Acontent`, { headers })).json();
      expect(dbRead.servedFrom).toBe('database');
      expect(dbRead.records[0]?.title).toBe('Database Authoritative Title');
      const statusAfter = await (await fetch(`${api}/cms/status`, { headers })).json();
      const contentStatus = statusAfter.modules.find((m: { moduleId: string }) => m.moduleId === 'cms:content');
      expect(contentStatus.readMode).toBe('database');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
