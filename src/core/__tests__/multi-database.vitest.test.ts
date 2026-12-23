import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DATABASE_CONTRACT_VERSION,
  DatabaseCircuitBreaker,
  ValdevraDatabaseError,
  assertWritableConnection,
  isContractVersionCompatible,
  normalizeDatabaseError,
  redactSensitiveText,
  withDatabaseRetry,
  type DatabaseConnectionConfig,
  type DatabaseConnectionHandle,
  type DatabaseHealth,
  type DatabaseProvider,
} from '@/src/valdevra/database';
import {
  DEFAULT_MODULE_ROUTING_RULES,
  analyzeDatabasePortability,
  resolveModuleConnection,
} from '@/src/plugins/valdevra-multi-database/core/routingEngine';
import {
  FIRESTORE_PROVIDER_ID,
  OFFICIAL_DATABASE_PROVIDER_CATALOG,
  POSTGRES_PROVIDER_ID,
  getProviderManifestById,
} from '@/src/plugins/valdevra-multi-database/core/providerCatalog';
import { isProjectOnlyDatabasePluginId } from '@/src/plugins/valdevra-multi-database/manifest';
import { cmsRoutes, parseAdminRoute } from '@/src/core/routes';
import { postgresDatabaseProvider } from '@/src/server/dbProviders/postgresProvider';
import { firestoreDatabaseProvider } from '@/src/server/dbProviders/firestoreProvider';
import { mountMultiDatabaseRoutes } from '@/src/server/multiDatabaseRoutes';
import {
  ProjectOutboxLedger,
  createProjectCacheNamespace,
} from '@/src/plugins/valdevra-multi-database/core/resilience';

function createThirdPartyMockProvider(id = 'valdevra-db-acme-test'): DatabaseProvider {
  const manifest = {
    id,
    name: 'ACME Test Provider',
    engineKind: 'document' as const,
    version: '1.0.0',
    contractVersion: DATABASE_CONTRACT_VERSION,
    minFrameworkVersion: '1.0.0',
    minCmsVersion: '1.0.0',
    author: 'ACME Third Party',
    license: 'MIT',
    description: 'Reference third-party provider proving contract extensibility.',
    releaseStatus: 'third-party' as const,
    recommendedRoles: ['primary', 'secondary'] as const,
    configSchema: [],
    capabilities: {
      crud: true,
      query: true,
      parameterizedSql: false,
      transactions: true,
      savepoints: false,
      batchOperations: true,
      bulkOperations: false,
      schemaManagement: false,
      collectionManagement: true,
      indexManagement: false,
      relationships: false,
      joins: false,
      aggregation: false,
      pagination: 'cursor' as const,
      fullTextSearch: false,
      streaming: false,
      realtimeSubscriptions: false,
      migrations: true,
      migrationMode: 'document-transform' as const,
      backup: true,
      restore: false,
      pointInTimeRecovery: false,
      importExport: false,
      monitoring: true,
      connectionPooling: false,
      readReplicas: false,
      nativeAdmin: false,
    },
    dependencies: ['valdevra-multi-database'],
  };

  return {
    id,
    version: '1.0.0',
    getManifest: () => manifest,
    getCapabilities: () => manifest.capabilities,
    async validateConfiguration(config: DatabaseConnectionConfig) {
      return {
        valid: Boolean(config.options.endpoint),
        errors: config.options.endpoint ? [] : ['endpoint is required'],
        warnings: [],
      };
    },
    async createConnection(config: DatabaseConnectionConfig): Promise<DatabaseConnectionHandle> {
      return {
        id: config.id,
        projectId: config.projectId,
        providerId: id,
        environment: config.environment,
        role: config.role,
        readOnly: config.readOnly,
        connectedAt: new Date().toISOString(),
        close: async () => undefined,
      };
    },
    async healthCheck(): Promise<DatabaseHealth> {
      return {
        status: 'healthy',
        latencyMs: 4,
        checkedAt: new Date().toISOString(),
        serverVersion: 'acme-1.0',
        message: 'Healthy test provider.',
      };
    },
    async disconnect() {},
    async executeQuery(_conn, query) {
      return {
        rows: [{ query }],
        rowCount: 1,
        durationMs: 2,
        columns: ['query'],
      };
    },
    async inspectSchema() {
      return {
        providerKind: 'document',
        collections: [{ name: 'articles', documentCountEstimate: null, sampleFields: ['title'], subcollections: [] }],
      };
    },
    async applyMigration(_conn, step, opts) {
      return {
        applied: !opts?.dryRun,
        durationMs: 1,
        note: opts?.dryRun ? `dry-run:${step.version}` : `applied:${step.version}`,
      };
    },
    async createBackup() {
      return {
        verified: true,
        integrityHash: 'deadbeef0123456789abcdef',
        sizeBytes: 128,
        recordCount: 1,
      };
    },
  };
}

describe('Valdevra.js database contracts & resilience helpers', () => {
  it('validates contract version compatibility', () => {
    expect(isContractVersionCompatible('1.0.0', 1)).toBe(true);
    expect(isContractVersionCompatible('1.4.2', 1)).toBe(true);
    expect(isContractVersionCompatible('2.0.0', 1)).toBe(false);
    expect(isContractVersionCompatible('invalid', 1)).toBe(false);
  });

  it('identifies project-only database plugins correctly', () => {
    expect(isProjectOnlyDatabasePluginId('valdevra-multi-database')).toBe(true);
    expect(isProjectOnlyDatabasePluginId('valdevra-db-postgres')).toBe(true);
    expect(isProjectOnlyDatabasePluginId('valdevra-db-firestore')).toBe(true);
    expect(isProjectOnlyDatabasePluginId('valdevra-db-custom')).toBe(true);
    expect(isProjectOnlyDatabasePluginId('valdevra-seo-pro')).toBe(false);
  });

  it('redacts sensitive connection strings, passwords, tokens, and private keys', () => {
    const raw =
      'Error connecting to postgres://admin:supersecret@db.internal:5432/app password=myPass123 token="tok_xyz" -----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain('supersecret');
    expect(clean).not.toContain('myPass123');
    expect(clean).not.toContain('tok_xyz');
    expect(clean).not.toContain('BEGIN PRIVATE KEY');
    expect(clean).toContain('[REDACTED]');
  });

  it('normalizes PostgreSQL-style errors without leaking credentials', () => {
    const err = Object.assign(new Error('password=secret failed for user'), { code: '28P01' });
    const normalized = normalizeDatabaseError(err, POSTGRES_PROVIDER_ID);
    expect(normalized.code).toBe('AUTHENTICATION_FAILURE');
    expect(normalized.status).toBe(401);
    expect(normalized.diagnostic).not.toContain('secret');
  });

  it('enforces read-only write guard', () => {
    expect(() => assertWritableConnection({ id: 'ro-1', readOnly: true })).toThrow(ValdevraDatabaseError);
    expect(() => assertWritableConnection({ id: 'rw-1', readOnly: false })).not.toThrow();
  });

  it('opens circuit breaker after threshold and rejects retries while open', async () => {
    const breaker = new DatabaseCircuitBreaker(2, 60_000);
    breaker.recordFailure();
    expect(breaker.getState().state).toBe('closed');
    breaker.recordFailure();
    expect(breaker.getState().state).toBe('open');
    await expect(
      withDatabaseRetry(async () => 'ok', { breaker, maxAttempts: 1 })
    ).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });

  it('parses /admin/projects/:projectId/databases routes canonically', () => {
    const url = cmsRoutes.projectDatabases('project-default');
    expect(url).toBe('/admin/projects/project-default/databases');
    expect(parseAdminRoute(url)).toEqual({
      kind: 'project-databases',
      projectId: 'project-default',
    });
  });
});

describe('MULTI-DATABASE routing & portability engine', () => {
  const manifests = new Map(OFFICIAL_DATABASE_PROVIDER_CATALOG.map((m) => [m.id, m]));

  it('routes reads to replica and blocks writes on read-only connections', () => {
    const primary = {
      id: 'c-primary',
      projectId: 'p1',
      name: 'PG Primary',
      providerId: POSTGRES_PROVIDER_ID,
      environment: 'production' as const,
      role: 'primary' as const,
      readOnly: false,
      isPrimary: true,
      options: {},
      hasSecretConfigured: true,
      health: { status: 'healthy' as const, latencyMs: 5, checkedAt: new Date().toISOString() },
      circuitState: 'closed' as const,
      createdAt: '',
      updatedAt: '',
    };
    const replica = {
      ...primary,
      id: 'c-replica',
      name: 'PG Replica',
      role: 'read-replica' as const,
      readOnly: true,
      isPrimary: false,
    };
    const rules = DEFAULT_MODULE_ROUTING_RULES.map((r) =>
      r.moduleId === 'cms:content'
        ? { ...r, connectionId: primary.id, readReplicaConnectionId: replica.id }
        : r.moduleId === 'analytics'
          ? { ...r, connectionId: replica.id }
          : r
    );

    const readRes = resolveModuleConnection({
      moduleId: 'cms:content',
      operation: 'read',
      rules,
      connections: [primary, replica],
      manifests,
    });
    expect(readRes.connection.id).toBe('c-replica');
    expect(readRes.resolvedVia).toBe('read-replica');

    expect(() =>
      resolveModuleConnection({
        moduleId: 'analytics',
        operation: 'write',
        rules,
        connections: [primary, replica],
        manifests,
      })
    ).toThrow(/read-only/i);
  });

  it('warns explicitly on relational-to-document gaps and Redis non-primary positioning', () => {
    const pg = getProviderManifestById(POSTGRES_PROVIDER_ID)!;
    const fs = getProviderManifestById(FIRESTORE_PROVIDER_ID)!;
    const redis = getProviderManifestById('valdevra-db-redis')!;

    const pgToFs = analyzeDatabasePortability(pg, fs);
    expect(pgToFs.mode).toBe('relational-to-document');
    expect(pgToFs.requiresTransformation).toBe(true);
    expect(pgToFs.warnings.some((w) => w.area.includes('Joins'))).toBe(true);
    expect(pgToFs.warnings.some((w) => w.area.includes('SQL'))).toBe(true);

    const pgToRedis = analyzeDatabasePortability(pg, redis);
    expect(pgToRedis.compatibilityScore).toBeLessThanOrEqual(25);
    expect(pgToRedis.warnings.some((w) => w.area.includes('Non-Primary'))).toBe(true);
  });
});

describe('PostgreSQL & Firestore server adapter validation', () => {
  it('validates PostgreSQL config cleanly', async () => {
    const bad = await postgresDatabaseProvider.validateConfiguration({
      id: 'pg-bad',
      projectId: 'p1',
      name: 'bad',
      providerId: POSTGRES_PROVIDER_ID,
      environment: 'production',
      role: 'primary',
      readOnly: false,
      options: { port: 99999 },
    });
    expect(bad.valid).toBe(false);
  });

  it('rejects non-loopback Firestore emulator hosts to prevent SSRF', async () => {
    const bad = await firestoreDatabaseProvider.validateConfiguration({
      id: 'fs-bad',
      projectId: 'p1',
      name: 'bad',
      providerId: FIRESTORE_PROVIDER_ID,
      environment: 'development',
      role: 'primary',
      readOnly: false,
      options: { gcpProjectId: 'valid-project-id', useEmulator: true, emulatorHost: '169.254.169.254:80' },
    });
    expect(bad.valid).toBe(false);
  });
});

describe('MULTI-DATABASE Express API integration & isolation', () => {
  let server: http.Server;
  let baseUrl: string;
  const thirdParty = createThirdPartyMockProvider();

  beforeAll(async () => {
    process.env.VALDEVRA_DB_TEST_SECRET = 'never-leak-this-token';
    const app = express();
    app.use(express.json());
    mountMultiDatabaseRoutes(app, {
      getProjects: () => [
        { id: 'project-default', name: 'Default Project', slug: 'default' },
        { id: 'project-beta', name: 'Beta Project', slug: 'beta' },
      ],
      extraProviders: [thirdParty],
      persistencePath: false,
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    delete process.env.VALDEVRA_DB_TEST_SECRET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('blocks global Studio scope with HTTP 403 STUDIO_SCOPE_FORBIDDEN', async () => {
    const res1 = await fetch(`${baseUrl}/api/studio/databases/overview`);
    expect(res1.status).toBe(403);
    expect((await res1.json()).code).toBe('STUDIO_SCOPE_FORBIDDEN');

    const res2 = await fetch(`${baseUrl}/api/studio/projects/studio/databases/overview`);
    expect(res2.status).toBe(403);
    expect((await res2.json()).code).toBe('STUDIO_SCOPE_FORBIDDEN');
  });

  it('returns 404 for unknown projects', async () => {
    const res = await fetch(`${baseUrl}/api/studio/projects/non-existent/databases/overview`);
    expect(res.status).toBe(404);
  });

  it('blocks installing planned providers and rejects plaintext secrets', async () => {
    const planned = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/valdevra-db-mysql/install`,
      { method: 'POST' }
    );
    expect(planned.status).toBe(400);

    await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/${thirdParty.id}/install`,
      { method: 'POST' }
    );

    const plaintextAttempt = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'bad-secret',
          providerId: thirdParty.id,
          environment: 'production',
          role: 'primary',
          readOnly: false,
          options: { endpoint: 'https://acme.test', password: 'plaintext-password' },
        }),
      }
    );
    expect(plaintextAttempt.status).toBe(400);
  });

  it('isolates projects, supports third-party provider lifecycle, enforces primary & restore guards, and never echoes secrets', async () => {
    // Create connection in project-default using env secretRef
    const createRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'acme-prod',
          providerId: thirdParty.id,
          environment: 'production',
          role: 'primary',
          readOnly: false,
          secretRef: 'VALDEVRA_DB_TEST_SECRET',
          options: { endpoint: 'https://acme.test' },
        }),
      }
    );
    expect(createRes.status).toBe(201);
    const createdText = await createRes.text();
    expect(createdText).not.toContain('never-leak-this-token');
    const created = JSON.parse(createdText);
    const connId: string = created.connection.id;
    expect(created.connection.hasSecretConfigured).toBe(true);

    // Untested connection cannot become primary
    const unverifiedPrimary = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/set-primary`,
      { method: 'POST' }
    );
    expect(unverifiedPrimary.status).toBe(409);

    // Test connection -> healthy -> promote primary
    const testRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/test`,
      { method: 'POST' }
    );
    expect((await testRes.json()).health.status).toBe('healthy');

    const promoteRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/set-primary`,
      { method: 'POST' }
    );
    expect(promoteRes.status).toBe(200);

    // Uninstall provider while connection exists must be blocked
    const uninstallBlocked = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/${thirdParty.id}`,
      { method: 'DELETE' }
    );
    expect(uninstallBlocked.status).toBe(409);

    // Verify project-beta remains completely isolated (0 providers, 0 connections)
    const betaRes = await fetch(`${baseUrl}/api/studio/projects/project-beta/databases/overview`);
    const beta = await betaRes.json();
    expect(beta.installedProviders).toHaveLength(0);
    expect(beta.connections).toHaveLength(0);

    // Backup & production restore requires explicit confirmation token
    const bkpRes = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/backups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ connectionId: connId, label: 'prod-snap', scope: 'collections' }),
    });
    expect(bkpRes.status).toBe(201);
    const backupId: string = (await bkpRes.json()).backup.id;

    const unconfirmedRestore = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}/restore`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetConnectionId: connId }),
      }
    );
    expect(unconfirmedRestore.status).toBe(403);

    const confirmedRestore = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}/restore`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetConnectionId: connId,
          confirmProductionOverwrite: 'CONFIRM_RESTORE:project-default',
        }),
      }
    );
    expect(confirmedRestore.status).toBe(200);
  });
});

describe('MULTI-DATABASE restart persistence, caching, outbox & Firestore emulator', () => {
  it('persists project registry across server restarts without writing plaintext secrets', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'valdevra-mdb-'));
    const dbFile = path.join(tmpDir, 'registry.json');
    process.env.VALDEVRA_DB_PERSIST_SECRET = 'ultra-secret-value-999';
    try {
      const app1 = express();
      app1.use(express.json());
      const thirdParty = createThirdPartyMockProvider('valdevra-db-persist-test');
      const projects = [{ id: 'project-alpha', name: 'Alpha', slug: 'alpha' }];
      mountMultiDatabaseRoutes(app1, {
        getProjects: () => projects,
        extraProviders: [thirdParty],
        persistencePath: dbFile,
      });
      const s1 = await new Promise<http.Server>((resolve) => {
        const srv = app1.listen(0, '127.0.0.1', () => resolve(srv));
      });
      const p1 = (s1.address() as { port: number }).port;
      await fetch(`http://127.0.0.1:${p1}/api/studio/projects/project-alpha/databases/providers/${thirdParty.id}/install`, {
        method: 'POST',
      });
      await fetch(`http://127.0.0.1:${p1}/api/studio/projects/project-alpha/databases/connections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'alpha-conn',
          providerId: thirdParty.id,
          environment: 'staging',
          role: 'primary',
          readOnly: false,
          secretRef: 'VALDEVRA_DB_PERSIST_SECRET',
          options: { endpoint: 'https://alpha.test' },
        }),
      });
      await new Promise<void>((resolve) => s1.close(() => resolve()));

      // Confirm zero plaintext secrets exist in the persisted JSON file
      const rawDisk = fs.readFileSync(dbFile, 'utf8');
      expect(rawDisk).toContain('VALDEVRA_DB_PERSIST_SECRET');
      expect(rawDisk).not.toContain('ultra-secret-value-999');

      // Re-mount fresh Express app simulating restart
      const app2 = express();
      mountMultiDatabaseRoutes(app2, {
        getProjects: () => projects,
        extraProviders: [thirdParty],
        persistencePath: dbFile,
      });
      const s2 = await new Promise<http.Server>((resolve) => {
        const srv = app2.listen(0, '127.0.0.1', () => resolve(srv));
      });
      const p2 = (s2.address() as { port: number }).port;
      const res = await fetch(`http://127.0.0.1:${p2}/api/studio/projects/project-alpha/databases/overview`);
      const overview = await res.json();
      expect(overview.installedProviders).toHaveLength(1);
      expect(overview.connections).toHaveLength(1);
      expect(overview.connections[0].name).toBe('alpha-conn');
      expect(overview.connections[0].hasSecretConfigured).toBe(true);
      await new Promise<void>((resolve) => s2.close(() => resolve()));
    } finally {
      delete process.env.VALDEVRA_DB_PERSIST_SECRET;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('isolates project cache namespaces, deduplicates concurrent loads, and invalidates by tag', async () => {
    const cacheA = createProjectCacheNamespace('proj-a', 'production');
    const cacheB = createProjectCacheNamespace('proj-b', 'production');
    cacheA.set('posts:list', ['a1'], { tags: ['posts'] });
    expect(cacheB.get('posts:list')).toBeUndefined();
    expect(cacheA.invalidateByTag('posts')).toBe(1);
    expect(cacheA.get('posts:list')).toBeUndefined();

    let loadCalls = 0;
    const loader = async () => {
      loadCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true };
    };
    const [r1, r2] = await Promise.all([
      cacheA.getOrLoad('hot', loader),
      cacheA.getOrLoad('hot', loader),
    ]);
    expect(r1).toEqual({ ok: true });
    expect(r2).toEqual({ ok: true });
    expect(loadCalls).toBe(1);
  });

  it('tracks idempotent outbox workflows with retries, dead-lettering, and compensations', async () => {
    const outbox = new ProjectOutboxLedger('proj-a');
    const first = outbox.enqueue({
      idempotencyKey: 'sync-post-42',
      targetConnectionId: 'fs-1',
      operation: 'upsert_index',
      payload: { postId: '42' },
      maxAttempts: 2,
    });
    const dup = outbox.enqueue({
      idempotencyKey: 'sync-post-42',
      targetConnectionId: 'fs-1',
      operation: 'upsert_index',
      payload: { postId: '42' },
    });
    expect(dup.duplicate).toBe(true);
    expect(dup.record.id).toBe(first.record.id);

    const fail = async () => {
      throw new Error('temporary network outage');
    };
    const attempt1 = await outbox.dispatch(first.record.id, fail);
    expect(attempt1.status).toBe('retrying');

    let compensated = false;
    const attempt2 = await outbox.dispatch(first.record.id, fail, async () => {
      compensated = true;
    });
    expect(attempt2.status).toBe('compensated');
    expect(compensated).toBe(true);
  });

  it('connects Firestore REST adapter to a local loopback emulator and samples collection fields', async () => {
    const emulator = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url?.includes(':listCollectionIds')) {
        res.end(JSON.stringify({ collectionIds: ['posts'] }));
        return;
      }
      if (req.url?.includes('/documents/posts')) {
        res.end(
          JSON.stringify({
            documents: [
              {
                name: 'projects/demo-project/databases/(default)/documents/posts/p1',
                updateTime: '2026-12-23T00:00:00Z',
                fields: { title: { stringValue: 'Hello' }, slug: { stringValue: 'hello' } },
              },
            ],
          })
        );
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'not found' }));
    });
    await new Promise<void>((resolve) => emulator.listen(0, '127.0.0.1', () => resolve()));
    const port = (emulator.address() as { port: number }).port;

    try {
      const handle = await firestoreDatabaseProvider.createConnection({
        id: 'fs-emu',
        projectId: 'project-default',
        name: 'Firestore Emulator',
        providerId: FIRESTORE_PROVIDER_ID,
        environment: 'development',
        role: 'primary',
        readOnly: false,
        options: {
          gcpProjectId: 'demo-project',
          databaseId: '(default)',
          useEmulator: true,
          emulatorHost: `127.0.0.1:${port}`,
        },
      });
      const health = await firestoreDatabaseProvider.healthCheck(handle);
      expect(health.status).toBe('healthy');
      expect(health.serverVersion).toBe('firestore-emulator-v1');

      const schema = await firestoreDatabaseProvider.inspectSchema!(handle);
      expect(schema.collections?.[0].name).toBe('posts');
      expect(schema.collections?.[0].sampleFields).toEqual(['title', 'slug']);

      const query = await firestoreDatabaseProvider.executeQuery!(handle, 'posts', [], { maxRows: 10 });
      expect(query.rowCount).toBe(1);

      const backup = await firestoreDatabaseProvider.createBackup!(handle, {
        label: 'emu-snap',
        scope: 'collections',
      });
      expect(backup.verified).toBe(true);
      expect(backup.integrityHash).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await new Promise<void>((resolve) => emulator.close(() => resolve()));
    }
  });
});

