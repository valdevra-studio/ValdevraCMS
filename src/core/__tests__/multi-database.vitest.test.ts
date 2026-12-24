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
import { isSafeSqlReadQuery, postgresDatabaseProvider } from '@/src/server/dbProviders/postgresProvider';
import { firestoreDatabaseProvider } from '@/src/server/dbProviders/firestoreProvider';
import { mountMultiDatabaseRoutes } from '@/src/server/multiDatabaseRoutes';
import {
  ProjectOutboxLedger,
  createProjectCacheNamespace,
} from '@/src/plugins/valdevra-multi-database/core/resilience';
import {
  MULTI_DATABASE_DEFAULTS,
  multiDatabaseSettingsSchema,
} from '@/src/plugins/valdevra-multi-database/settings';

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

  it('redacts sensitive connection strings, passwords, tokens, Bearer headers, and private keys', () => {
    const raw =
      'Error connecting to postgres://admin:supersecret@db.internal:5432/app mysql://root:mySqlPw@db:3306/cms mongodb+srv://u:mongoPw@cluster/app redis://user:redPw@cache:6379 password=myPass123 token="tok_xyz" x-api-key: key_987654 Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig -----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain('supersecret');
    expect(clean).not.toContain('mySqlPw');
    expect(clean).not.toContain('mongoPw');
    expect(clean).not.toContain('redPw');
    expect(clean).not.toContain('myPass123');
    expect(clean).not.toContain('tok_xyz');
    expect(clean).not.toContain('key_987654');
    expect(clean).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(clean).not.toContain('BEGIN PRIVATE KEY');
    expect(clean).toContain('[REDACTED]');
  });

  it('normalizes PostgreSQL-style errors without leaking credentials', () => {
    const err = Object.assign(new Error('password=secret failed for user'), { code: '28P01' });
    const normalized = normalizeDatabaseError(err, POSTGRES_PROVIDER_ID);
    expect(normalized.code).toBe('AUTHENTICATION_FAILURE');
    expect(normalized.status).toBe(401);
    expect(normalized.diagnostic).not.toContain('secret');

    const rateErr = normalizeDatabaseError(new Error('Upstream returned HTTP 429 too many requests'));
    expect(rateErr.code).toBe('RATE_LIMIT');
    expect(rateErr.status).toBe(429);
    expect(rateErr.retryable).toBe(true);

    const resErr = normalizeDatabaseError(Object.assign(new Error('too many connections'), { code: '53300' }));
    expect(resErr.code).toBe('RESOURCE_EXHAUSTION');
    expect(resErr.status).toBe(503);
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

    // Non-infra validation errors do not trip the breaker
    const policyBreaker = new DatabaseCircuitBreaker(1, 60_000);
    await expect(
      withDatabaseRetry(
        async () => {
          throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'bad input');
        },
        { breaker: policyBreaker, maxAttempts: 1 }
      )
    ).rejects.toMatchObject({ code: 'DATA_VALIDATION_FAILURE' });
    expect(policyBreaker.getState().state).toBe('closed');

    // Half-open state admits exactly one concurrent probe request
    const probeBreaker = new DatabaseCircuitBreaker(1, 100);
    probeBreaker.recordFailure();
    await new Promise((r) => setTimeout(r, 120));
    expect(probeBreaker.canAttempt()).toBe(true);
    expect(probeBreaker.canAttempt()).toBe(false);
    probeBreaker.recordSuccess();
    expect(probeBreaker.getState().state).toBe('closed');
  });

  it('parses /admin/projects/:projectId/databases routes canonically', () => {
    const url = cmsRoutes.projectDatabases('project-default');
    expect(url).toBe('/admin/projects/project-default/databases');
    expect(parseAdminRoute(url)).toEqual({
      kind: 'project-databases',
      projectId: 'project-default',
    });
  });

  it('enforces STUDIO_SCOPE_FORBIDDEN in global scope and allows passing scope guard inside a project', async () => {
    const { ValdevraKernel } = await import('@/src/core/kernel');
    const { MemoryDataAdapter } = await import('@/src/core/storage/adapter');
    const kernel = new ValdevraKernel({ adapter: new MemoryDataAdapter(), disableBroadcast: true });
    await kernel.boot();

    // Global Studio context blocks project-only database plugin activation
    const globalResult = await kernel.activatePlugin('valdevra-multi-database');
    expect(globalResult).toBe(false);
    expect(
      kernel.getSnapshot().diagnostics.some((d) => d.message.includes('STUDIO_SCOPE_FORBIDDEN'))
    ).toBe(true);

    const logsBeforeProject = kernel
      .getSnapshot()
      .diagnostics.filter((d) => d.message.includes('STUDIO_SCOPE_FORBIDDEN')).length;

    // Switching into Default Root Project clears the STUDIO_SCOPE_FORBIDDEN guard
    await kernel.switchProjectContext('project-default');
    await kernel.activatePlugin('valdevra-multi-database');
    const logsAfterProject = kernel
      .getSnapshot()
      .diagnostics.filter((d) => d.message.includes('STUDIO_SCOPE_FORBIDDEN')).length;
    expect(logsAfterProject).toBe(logsBeforeProject);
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

    const disconnectedReplica = {
      ...replica,
      health: { status: 'disconnected' as const, latencyMs: null, checkedAt: new Date().toISOString() },
    };
    const fallbackRes = resolveModuleConnection({
      moduleId: 'cms:content',
      operation: 'read',
      rules,
      connections: [primary, disconnectedReplica],
      manifests,
    });
    expect(fallbackRes.connection.id).toBe('c-primary');
    expect(fallbackRes.resolvedVia).toBe('explicit-rule');
  });

  it('exposes strictly PostgreSQL and Firestore in official catalog and warns on relational-to-document gaps', () => {
    expect(OFFICIAL_DATABASE_PROVIDER_CATALOG.map((m) => m.id)).toEqual([
      POSTGRES_PROVIDER_ID,
      FIRESTORE_PROVIDER_ID,
    ]);
    expect(getProviderManifestById('valdevra-db-mysql')).toBeUndefined();
    expect(getProviderManifestById('valdevra-db-mariadb')).toBeUndefined();
    expect(getProviderManifestById('valdevra-db-sqlite')).toBeUndefined();
    expect(getProviderManifestById('valdevra-db-mongodb')).toBeUndefined();
    expect(getProviderManifestById('valdevra-db-redis')).toBeUndefined();

    const pg = getProviderManifestById(POSTGRES_PROVIDER_ID)!;
    const fs = getProviderManifestById(FIRESTORE_PROVIDER_ID)!;

    const pgToFs = analyzeDatabasePortability(pg, fs);
    expect(pgToFs.mode).toBe('relational-to-document');
    expect(pgToFs.requiresTransformation).toBe(true);
    expect(pgToFs.warnings.some((w) => w.area.includes('Joins'))).toBe(true);
    expect(pgToFs.warnings.some((w) => w.area.includes('SQL'))).toBe(true);

    // Synthetic key-value contract fixture verifies non-primary engine guard without shipping a placeholder provider
    const syntheticKv = {
      ...fs,
      id: 'valdevra-db-custom-kv-fixture',
      name: 'Synthetic Key-Value Fixture',
      engineKind: 'key-value' as const,
      releaseStatus: 'third-party' as const,
    };
    const pgToKv = analyzeDatabasePortability(pg, syntheticKv);
    expect(pgToKv.compatibilityScore).toBeLessThanOrEqual(25);
    expect(pgToKv.warnings.some((w) => w.area.includes('Non-Primary'))).toBe(true);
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
      options: { port: 99999, sslMode: 'invalid-mode', poolMax: 99 },
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.some((e) => e.includes('port'))).toBe(true);
    expect(bad.errors.some((e) => e.includes('sslMode'))).toBe(true);
    expect(bad.errors.some((e) => e.includes('poolMax'))).toBe(true);

    const warnProd = await postgresDatabaseProvider.validateConfiguration({
      id: 'pg-warn',
      projectId: 'p1',
      name: 'warn',
      providerId: POSTGRES_PROVIDER_ID,
      environment: 'production',
      role: 'primary',
      readOnly: false,
      options: { host: 'db.internal', database: 'app', port: 5432, sslMode: 'disable', poolMax: 10 },
    });
    expect(warnProd.valid).toBe(true);
    expect(warnProd.warnings.some((w) => w.includes('TLS'))).toBe(true);
  });

  it('enforces strict read-only SQL check including mutating CTEs, SELECT INTO, and admin functions', () => {
    expect(isSafeSqlReadQuery('SELECT version()')).toBe(true);
    expect(isSafeSqlReadQuery("SELECT * FROM posts WHERE status = 'updated'")).toBe(true);
    expect(isSafeSqlReadQuery('WITH active AS (SELECT id FROM posts) SELECT * FROM active')).toBe(true);
    expect(isSafeSqlReadQuery('EXPLAIN SELECT 1')).toBe(true);
    expect(isSafeSqlReadQuery('WITH d AS (DELETE FROM posts RETURNING *) SELECT * FROM d')).toBe(false);
    expect(isSafeSqlReadQuery('SELECT * INTO backup_posts FROM posts')).toBe(false);
    expect(isSafeSqlReadQuery('SELECT pg_terminate_backend(123)')).toBe(false);
    expect(isSafeSqlReadQuery("SELECT lo_import('/etc/passwd')")).toBe(false);
    expect(isSafeSqlReadQuery("SELECT pg_read_file('/etc/passwd')")).toBe(false);
    expect(isSafeSqlReadQuery('SELECT pg_sleep(30)')).toBe(false);
    expect(isSafeSqlReadQuery('SELECT pg_advisory_lock(42)')).toBe(false);
    expect(isSafeSqlReadQuery("SELECT nextval('posts_id_seq')")).toBe(false);
    expect(isSafeSqlReadQuery("SELECT setval('posts_id_seq', 100)")).toBe(false);
    expect(isSafeSqlReadQuery("SELECT set_config('statement_timeout', '0', false)")).toBe(false);
    expect(isSafeSqlReadQuery("SELECT * FROM dblink('host=evil', 'SELECT 1') AS t(a int)")).toBe(false);
    expect(isSafeSqlReadQuery('SELECT 1; DROP TABLE posts')).toBe(false);
    expect(isSafeSqlReadQuery('UPDATE posts SET title = \'x\'')).toBe(false);
  });

  it('allows PostgreSQL dry-run migrations on read-only connections and blocks live apply', async () => {
    const roHandle: DatabaseConnectionHandle = {
      id: 'pg-ro',
      projectId: 'p1',
      providerId: POSTGRES_PROVIDER_ID,
      environment: 'production',
      role: 'read-replica',
      readOnly: true,
      connectedAt: new Date().toISOString(),
      close: async () => undefined,
    };
    const dryRun = await postgresDatabaseProvider.applyMigration!(
      roHandle,
      { version: '001', name: 'check', scope: 'project', upStatement: 'SELECT 1', checksum: 'abc' },
      { dryRun: true }
    );
    expect(dryRun.applied).toBe(false);
    await expect(
      postgresDatabaseProvider.applyMigration!(roHandle, {
        version: '001',
        name: 'live',
        scope: 'project',
        upStatement: 'CREATE TABLE x (id int)',
        checksum: 'abc',
      })
    ).rejects.toMatchObject({ code: 'READ_ONLY_VIOLATION' });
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

  it('rejects unknown non-scope providers and plaintext secrets', async () => {
    const removedProvider = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/valdevra-db-mysql/install`,
      { method: 'POST' }
    );
    expect(removedProvider.status).toBe(404);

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
    const confirmedRestoreBody = await confirmedRestore.json();
    expect(confirmedRestoreBody.restored).toBe(false);
    expect(confirmedRestoreBody.preflightVerified).toBe(true);
    expect(confirmedRestoreBody.executionMode).toBe('preflight-only');

    // PATCH primary guards: cannot switch active primary to read-only or read-replica
    const patchRo = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readOnly: true }),
      }
    );
    expect(patchRo.status).toBe(403);

    const patchReplica = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'read-replica' }),
      }
    );
    expect(patchReplica.status).toBe(409);

    // PATCH rejects invalid options and resets health when valid options change
    const patchInvalid = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ options: { endpoint: '' } }),
      }
    );
    expect(patchInvalid.status).toBe(400);

    const patchValid = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ options: { endpoint: 'https://acme-v2.test' } }),
      }
    );
    expect(patchValid.status).toBe(200);
    expect((await patchValid.json()).connection.health.status).toBe('unknown');

    // test-all re-tests project connections cleanly
    const testAll = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/test-all`,
      { method: 'POST' }
    );
    expect(testAll.status).toBe(200);
    const testAllBody = await testAll.json();
    expect(testAllBody.results).toHaveLength(1);
    expect(testAllBody.results[0].health.status).toBe('healthy');

    // Prototype pollution keys rejected on JSON payloads
    const protoAttempt = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/settings`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: '{"__proto__":{"polluted":true}}',
      }
    );
    expect(protoAttempt.status).toBe(400);

    // Routing & ownership reject unknown / duplicate moduleIds
    const badRoute = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/routing`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routingRules: [{ moduleId: 'unknown:module', connectionId: null }] }),
      }
    );
    expect(badRoute.status).toBe(400);

    const dupOwn = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/ownership`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownership: [
            { moduleId: 'cms:content', entityGroup: 'a', primaryOwnerConnectionId: null, sourceOfTruth: 'unassigned', notes: '' },
            { moduleId: 'cms:content', entityGroup: 'b', primaryOwnerConnectionId: null, sourceOfTruth: 'unassigned', notes: '' },
          ],
        }),
      }
    );
    expect(dupOwn.status).toBe(400);

    // Ownership rejects sourceOfTruth=project-database without an owner connection
    const invalidOwn = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/ownership`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownership: [
            { moduleId: 'cms:content', entityGroup: 'Pages', primaryOwnerConnectionId: null, sourceOfTruth: 'project-database', notes: '' },
          ],
        }),
      }
    );
    expect(invalidOwn.status).toBe(400);

    // Partial PUT /routing merges without dropping other modules and preserves canonical requiredCapabilities
    const partialRouteRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/routing`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routingRules: [
            { moduleId: 'cms:members', connectionId: connId, fallbackPolicy: 'fail-closed', requiredCapabilities: [] },
          ],
        }),
      }
    );
    expect(partialRouteRes.status).toBe(200);
    const partialRouteOverview = await partialRouteRes.json();
    expect(partialRouteOverview.routingRules).toHaveLength(DEFAULT_MODULE_ROUTING_RULES.length);
    const membersRule = (partialRouteOverview.routingRules as Array<{ moduleId: string; requiredCapabilities: string[] }>).find(
      (r) => r.moduleId === 'cms:members'
    );
    expect(membersRule?.requiredCapabilities).toEqual(['crud', 'transactions']);

    // Routing warns when assigning a connection whose provider lacks requiredCapabilities (e.g. realtimeSubscriptions)
    const capWarnRouteRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/routing`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routingRules: [
            { moduleId: 'realtime', connectionId: connId, fallbackPolicy: 'fail-closed', requiredCapabilities: [] },
          ],
        }),
      }
    );
    expect(capWarnRouteRes.status).toBe(200);
    const capWarnBody = await capWarnRouteRes.json();
    expect(Array.isArray(capWarnBody.warnings)).toBe(true);
    expect(capWarnBody.warnings.some((w: string) => w.includes('realtimeSubscriptions'))).toBe(true);

    // Query rejects blank SQL/query text and oversized params arrays
    const emptyQueryRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/query`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '   ' }),
      }
    );
    expect(emptyQueryRes.status).toBe(400);

    const hugeParamsRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/query`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'SELECT 1', params: Array.from({ length: 101 }, (_, i) => i) }),
      }
    );
    expect(hugeParamsRes.status).toBe(400);

    // Duplicate live migration version is blocked with 409 CONFLICT and drift warning
    const mig1 = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/migrations/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        dryRun: false,
        step: { version: '001', name: 'init', scope: 'project', upStatement: 'create col a', checksum: '' },
      }),
    });
    expect(mig1.status).toBe(200);

    const migDup = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/migrations/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        dryRun: false,
        step: { version: '001', name: 'init-modified', scope: 'project', upStatement: 'create col b', checksum: '' },
      }),
    });
    expect(migDup.status).toBe(409);
    expect((await migDup.json()).error).toMatch(/Checksum drift/i);

    // Dry-run for an already-applied version remains allowed
    const migDryDup = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/migrations/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        dryRun: true,
        step: { version: '001', name: 'init-check', scope: 'project', upStatement: 'create col a', checksum: '' },
      }),
    });
    expect(migDryDup.status).toBe(200);

    // Whitespace-only migration fields are rejected and version trimming prevents duplicate bypass
    const migBlank = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/migrations/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        dryRun: false,
        step: { version: '   ', name: 'blank', scope: 'project', upStatement: '   ', checksum: '' },
      }),
    });
    expect(migBlank.status).toBe(400);

    const migTrim1 = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/migrations/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        dryRun: false,
        step: { version: ' 002_trim ', name: ' trim test ', scope: 'project', upStatement: 'create col t', checksum: '' },
      }),
    });
    expect(migTrim1.status).toBe(200);
    expect((await migTrim1.json()).record.version).toBe('002_trim');

    const migTrimDup = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/migrations/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectionId: connId,
        dryRun: false,
        step: { version: '002_trim', name: 'dup', scope: 'project', upStatement: 'create col t2', checksum: '' },
      }),
    });
    expect(migTrimDup.status).toBe(409);

    // Reset circuit breaker explicitly and verify audit entry + targetType filter
    const resetCb = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/reset-circuit`,
      { method: 'POST' }
    );
    expect(resetCb.status).toBe(200);
    expect((await resetCb.json()).connection.circuitState).toBe('closed');

    // Audit endpoint supports status and targetType filtering
    const blockedAudit = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/audit?status=blocked`
    );
    expect(blockedAudit.status).toBe(200);
    const blockedEntries = (await blockedAudit.json()).auditLog as Array<{ status: string }>;
    expect(blockedEntries.length).toBeGreaterThan(0);
    expect(blockedEntries.every((e) => e.status === 'blocked')).toBe(true);

    const connAudit = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/audit?targetType=connection`
    );
    expect(connAudit.status).toBe(200);
    const connEntries = (await connAudit.json()).auditLog as Array<{ targetType: string; action: string }>;
    expect(connEntries.some((e) => e.action === 'connection.circuit_reset')).toBe(true);
    expect(connEntries.every((e) => e.targetType === 'connection')).toBe(true);

    // Live route resolution diagnostic
    const resolveOk = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/routing/resolve?moduleId=cms:content&operation=read`
    );
    expect(resolveOk.status).toBe(200);
    const resolveBody = await resolveOk.json();
    expect(resolveBody.resolvedVia).toBe('project-primary');
    expect(resolveBody.connection.id).toBe(connId);

    const resolveBad = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/routing/resolve?moduleId=bad&operation=read`
    );
    expect(resolveBad.status).toBe(400);

    // Invalid backup scope rejected
    const badScopeBkp = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/backups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ connectionId: connId, label: 'bad-scope', scope: 'arbitrary' }),
    });
    expect(badScopeBkp.status).toBe(400);

    // Cross-provider restore blocked with 409 CONFLICT
    await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/${FIRESTORE_PROVIDER_ID}/install`,
      { method: 'POST' }
    );
    const fsConnRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'fs-mismatch',
          providerId: FIRESTORE_PROVIDER_ID,
          environment: 'development',
          role: 'secondary',
          readOnly: false,
          options: { gcpProjectId: 'mismatch-proj', databaseId: '(default)', useEmulator: false },
        }),
      }
    );
    expect(fsConnRes.status).toBe(201);
    const fsConnPayload = (await fsConnRes.json()) as {
      connection: { id: string };
      warnings?: string[];
    };
    expect(Array.isArray(fsConnPayload.warnings)).toBe(true);
    expect(fsConnPayload.warnings!.some((w) => w.includes('secretRef'))).toBe(true);
    const fsConnId: string = fsConnPayload.connection.id;
    const crossRestore = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}/restore`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetConnectionId: fsConnId }),
      }
    );
    expect(crossRestore.status).toBe(409);

    // Disabling a provider blocks operational routes & routing/resolve, and test-all reports disconnected
    const disableRes = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/${thirdParty.id}/toggle`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      }
    );
    expect(disableRes.status).toBe(200);

    const disabledExplore = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/explore`
    );
    expect(disabledExplore.status).toBe(503);

    const disabledQuery = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/query`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'test' }),
      }
    );
    expect(disabledQuery.status).toBe(503);

    const disabledResolve = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/routing/resolve?moduleId=cms:content&operation=read`
    );
    expect(disabledResolve.status).toBe(503);

    const disabledPromote = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/${connId}/set-primary`,
      { method: 'POST' }
    );
    expect(disabledPromote.status).toBe(503);

    const disabledRestore = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}/restore`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetConnectionId: connId, confirmProductionOverwrite: 'CONFIRM_RESTORE:project-default' }),
      }
    );
    expect(disabledRestore.status).toBe(503);

    const testAllDisabled = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/connections/test-all`,
      { method: 'POST' }
    );
    const testAllDisabledBody = await testAllDisabled.json();
    const acmeResult = (testAllDisabledBody.results as Array<{ connectionId: string; health: { status: string } }>).find(
      (r) => r.connectionId === connId
    );
    expect(acmeResult?.health.status).toBe('disconnected');

    // Settings schema bounds align with server API limits
    const parsedBounds = multiDatabaseSettingsSchema.safeParse({
      ...MULTI_DATABASE_DEFAULTS,
      backupRetentionDays: 3650,
      rpoTargetMinutes: 10080,
      rtoTargetMinutes: 10080,
      maxQueryRows: 1,
      queryTimeoutMs: 10000,
    });
    expect(parsedBounds.success).toBe(true);
    expect(
      multiDatabaseSettingsSchema.safeParse({
        ...MULTI_DATABASE_DEFAULTS,
        backupRetentionDays: 3651,
      }).success
    ).toBe(false);

    // Re-enable provider after test
    await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/providers/${thirdParty.id}/toggle`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      }
    );

    // Restoring onto a read-only connection is blocked with 403 READ_ONLY_VIOLATION
    const roConnRes = await fetch(`${baseUrl}/api/studio/projects/project-default/databases/connections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'acme-ro-replica',
        providerId: thirdParty.id,
        environment: 'development',
        role: 'read-replica',
        readOnly: true,
        options: { endpoint: 'https://ro.acme.test' },
      }),
    });
    expect(roConnRes.status).toBe(201);
    const roConnId: string = (await roConnRes.json()).connection.id;
    const roRestore = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}/restore`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetConnectionId: roConnId }),
      }
    );
    expect(roRestore.status).toBe(403);

    // Delete backup metadata record cleanly (and 404 on repeat)
    const delBkp = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}`,
      { method: 'DELETE' }
    );
    expect(delBkp.status).toBe(200);
    const delBkpBody = await delBkp.json();
    expect((delBkpBody.backups as Array<{ id: string }>).some((b) => b.id === backupId)).toBe(false);

    const delMissing = await fetch(
      `${baseUrl}/api/studio/projects/project-default/databases/backups/${backupId}`,
      { method: 'DELETE' }
    );
    expect(delMissing.status).toBe(404);
  });

  it('trips circuit breaker on repeated operational failures and blocks further calls until reset', async () => {
    let failCount = 0;
    const flaky = createThirdPartyMockProvider('valdevra-db-flaky-test');
    flaky.executeQuery = async () => {
      failCount += 1;
      throw new ValdevraDatabaseError('CONNECTION_FAILURE', 'Simulated unreachable database');
    };
    const app = express();
    app.use(express.json());
    mountMultiDatabaseRoutes(app, {
      getProjects: () => [{ id: 'proj-flaky', name: 'Flaky', slug: 'flaky' }],
      extraProviders: [flaky],
      persistencePath: false,
    });
    const srv = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const port = (srv.address() as { port: number }).port;
    const url = `http://127.0.0.1:${port}/api/studio/projects/proj-flaky/databases`;
    try {
      await fetch(`${url}/providers/${flaky.id}/install`, { method: 'POST' });
      const connRes = await fetch(`${url}/connections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'flaky-conn',
          providerId: flaky.id,
          environment: 'development',
          role: 'primary',
          readOnly: false,
          options: { endpoint: 'https://flaky.test' },
        }),
      });
      const connId: string = (await connRes.json()).connection.id;

      // 5 consecutive infra failures trip the breaker
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`${url}/connections/${connId}/query`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: 'ping' }),
        });
        expect(res.status).toBe(503);
      }
      expect(failCount).toBe(5);

      // 6th call is rejected by open circuit breaker without invoking executeQuery
      const blocked = await fetch(`${url}/connections/${connId}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'ping' }),
      });
      expect(blocked.status).toBe(503);
      expect((await blocked.json()).error).toMatch(/circuit breaker is open/i);
      expect(failCount).toBe(5);

      // Updating connection options resets an open circuit breaker and clears stale lastTestedAt
      const patchRes = await fetch(`${url}/connections/${connId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ options: { endpoint: 'https://fixed.flaky.test' } }),
      });
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()).connection;
      expect(patched.circuitState).toBe('closed');
      expect(patched.lastTestedAt).toBeUndefined();

      // Reset circuit allows calls again
      const resetRes = await fetch(`${url}/connections/${connId}/reset-circuit`, { method: 'POST' });
      expect(resetRes.status).toBe(200);
      expect((await resetRes.json()).connection.circuitState).toBe('closed');
      await fetch(`${url}/connections/${connId}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'ping' }),
      });
      expect(failCount).toBe(6);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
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
      // Save valid project settings & verify invalid bounds are rejected
      const badSettings = await fetch(
        `http://127.0.0.1:${p1}/api/studio/projects/project-alpha/databases/settings`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maxQueryRows: 99999 }),
        }
      );
      expect(badSettings.status).toBe(400);

      const goodSettings = await fetch(
        `http://127.0.0.1:${p1}/api/studio/projects/project-alpha/databases/settings`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ backupRetentionDays: 90, maxQueryRows: 150 }),
        }
      );
      expect(goodSettings.status).toBe(200);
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
      expect(overview.settings.backupRetentionDays).toBe(90);
      expect(overview.settings.maxQueryRows).toBe(150);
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

    // Bounded eviction & pruneExpired keep cache size capped
    const bounded = createProjectCacheNamespace('proj-bounded', 'staging', { maxEntries: 10 });
    for (let i = 0; i < 12; i++) {
      bounded.set(`k${i}`, i, { ttlMs: 5_000 });
    }
    expect(bounded.stats().entries).toBe(10);
    expect(bounded.get('k0')).toBeUndefined();
    expect(bounded.get('k11')).toBe(11);
    bounded.set('short-lived', 'bye', { ttlMs: 100 });
    await new Promise((r) => setTimeout(r, 120));
    expect(bounded.pruneExpired()).toBeGreaterThanOrEqual(1);

    // Invalidating while getOrLoad is pending prevents stale resurrection
    let finishLoad: ((v: string) => void) | null = null;
    const pendingLoad = cacheA.getOrLoad(
      'stale-race',
      () => new Promise<string>((resolve) => {
        finishLoad = resolve;
      })
    );
    cacheA.invalidate('stale-race');
    finishLoad!('stale-value');
    expect(await pendingLoad).toBe('stale-value');
    expect(cacheA.get('stale-race')).toBeUndefined();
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

    expect(() =>
      outbox.enqueue({
        idempotencyKey: '   ',
        targetConnectionId: 'fs-1',
        operation: 'upsert_index',
        payload: {},
      })
    ).toThrow(/idempotencyKey/i);
    expect(() =>
      outbox.enqueue({
        idempotencyKey: 'valid-key',
        targetConnectionId: 'fs-1',
        operation: '   ',
        payload: {},
      })
    ).toThrow(/operation/i);
  });

  it('connects Firestore REST adapter to a local loopback emulator and samples collection fields', async () => {
    const emulator = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url?.includes(':listCollectionIds')) {
        res.end(JSON.stringify({ collectionIds: ['posts'] }));
        return;
      }
      if (req.url?.includes('/documents/posts')) {
        const isPage2 = req.url.includes('pageToken=tok-page-2');
        res.end(
          JSON.stringify(
            isPage2
              ? {
                  documents: [
                    {
                      name: 'projects/demo-project/databases/(default)/documents/posts/p2',
                      updateTime: '2026-12-23T01:00:00Z',
                      fields: { title: { stringValue: 'Page 2' } },
                    },
                  ],
                }
              : {
                  documents: [
                    {
                      name: 'projects/demo-project/databases/(default)/documents/posts/p1',
                      updateTime: '2026-12-23T00:00:00Z',
                      fields: { title: { stringValue: 'Hello' }, slug: { stringValue: 'hello' } },
                    },
                  ],
                  nextPageToken: 'tok-page-2',
                }
          )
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

      const page1 = await firestoreDatabaseProvider.executeQuery!(handle, 'posts', [], { maxRows: 1 });
      expect(page1.rowCount).toBe(1);
      expect(page1.nextCursor).toBe('tok-page-2');

      const page2 = await firestoreDatabaseProvider.executeQuery!(handle, 'posts', [], {
        maxRows: 1,
        cursor: page1.nextCursor ?? undefined,
      });
      expect(page2.rowCount).toBe(1);
      expect((page2.rows[0] as { documentPath: string }).documentPath).toContain('/p2');
      expect(page2.nextCursor).toBeNull();

      // Read-only Firestore connection allows dry-run but blocks live migration apply
      const roHandle = await firestoreDatabaseProvider.createConnection({
        id: 'fs-ro',
        projectId: 'project-default',
        name: 'Firestore RO',
        providerId: FIRESTORE_PROVIDER_ID,
        environment: 'production',
        role: 'read-replica',
        readOnly: true,
        options: {
          gcpProjectId: 'demo-project',
          databaseId: '(default)',
          useEmulator: true,
          emulatorHost: `127.0.0.1:${port}`,
        },
      });
      const dryRunRes = await firestoreDatabaseProvider.applyMigration!(
        roHandle,
        { version: '001', name: 'init', scope: 'project', upStatement: '{}', checksum: 'abc' },
        { dryRun: true }
      );
      expect(dryRunRes.applied).toBe(false);
      await expect(
        firestoreDatabaseProvider.applyMigration!(roHandle, {
          version: '001',
          name: 'init',
          scope: 'project',
          upStatement: '{}',
          checksum: 'abc',
        })
      ).rejects.toMatchObject({ code: 'READ_ONLY_VIOLATION' });

      await expect(
        firestoreDatabaseProvider.applyMigration!(
          handle,
          { version: '002', name: 'empty', scope: 'project', upStatement: '   ', checksum: 'abc' },
          { dryRun: true }
        )
      ).rejects.toMatchObject({ code: 'DATA_VALIDATION_FAILURE' });

      const backup = await firestoreDatabaseProvider.createBackup!(handle, {
        label: 'emu-snap',
        scope: 'collections',
      });
      expect(backup.verified).toBe(true);
      expect(backup.integrityHash).toMatch(/^[0-9a-f]{64}$/);
      expect(backup.note).toMatch(/metadata snapshot/i);
    } finally {
      await new Promise<void>((resolve) => emulator.close(() => resolve()));
    }
  });

  it('executes idempotent Firestore backfill-field migration and reports metadata-only descriptors honestly', async () => {
    const patches: Array<{ url: string; body: unknown }> = [];
    const emulator = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.method === 'GET' && req.url?.includes('/documents/posts')) {
        res.end(
          JSON.stringify({
            documents: [
              {
                name: 'projects/demo-project/databases/(default)/documents/posts/p1',
                fields: { title: { stringValue: 'Already Has Version' }, schemaVersion: { integerValue: '1' } },
              },
              {
                name: 'projects/demo-project/databases/(default)/documents/posts/p2',
                fields: { title: { stringValue: 'Needs Backfill' } },
              },
            ],
          })
        );
        return;
      }
      if (req.method === 'PATCH') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk.toString('utf8');
        });
        req.on('end', () => {
          patches.push({ url: req.url ?? '', body: JSON.parse(body) });
          res.end(JSON.stringify({ ok: true }));
        });
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'not found' }));
    });
    await new Promise<void>((resolve) => emulator.listen(0, '127.0.0.1', () => resolve()));
    const port = (emulator.address() as { port: number }).port;
    try {
      const handle = await firestoreDatabaseProvider.createConnection({
        id: 'fs-mig',
        projectId: 'project-default',
        name: 'Firestore Mig',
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

      const freeform = await firestoreDatabaseProvider.applyMigration!(handle, {
        version: '001',
        name: 'doc-note',
        scope: 'project',
        upStatement: '// freeform metadata descriptor',
        checksum: 'abc',
      });
      expect(freeform.applied).toBe(false);
      expect(freeform.note).toMatch(/metadata only/i);

      const transform = JSON.stringify({
        collection: 'posts',
        operation: 'backfill-field',
        defaults: { schemaVersion: 2, archived: false },
      });
      const dryRun = await firestoreDatabaseProvider.applyMigration!(
        handle,
        { version: '002', name: 'backfill', scope: 'project', upStatement: transform, checksum: 'def' },
        { dryRun: true }
      );
      expect(dryRun.applied).toBe(false);
      expect(dryRun.note).toMatch(/2 document\(s\) missing field/i);
      expect(patches).toHaveLength(0);

      const applied = await firestoreDatabaseProvider.applyMigration!(handle, {
        version: '002',
        name: 'backfill',
        scope: 'project',
        upStatement: transform,
        checksum: 'def',
      });
      expect(applied.applied).toBe(true);
      expect(patches).toHaveLength(2);
      // p1 already had schemaVersion so only archived should be patched
      expect(patches[0].url).toContain('updateMask.fieldPaths=archived');
      expect(patches[0].url).not.toContain('schemaVersion');
      // p2 lacked both fields
      expect(patches[1].url).toContain('updateMask.fieldPaths=schemaVersion');
      expect(patches[1].url).toContain('updateMask.fieldPaths=archived');

      // Prototype keys rejected inside JSON transform
      await expect(
        firestoreDatabaseProvider.applyMigration!(
          handle,
          {
            version: '003',
            name: 'proto',
            scope: 'project',
            upStatement: '{"operation":"backfill-field","collection":"posts","defaults":{"__proto__":"x"}}',
            checksum: 'bad',
          },
          { dryRun: true }
        )
      ).rejects.toMatchObject({ code: 'DATA_VALIDATION_FAILURE' });
    } finally {
      await new Promise<void>((resolve) => emulator.close(() => resolve()));
    }
  });

  it('isolates 3 projects: A (PG+Firestore), B (PG only), C (Firestore only)', async () => {
    const app = express();
    app.use(express.json());
    mountMultiDatabaseRoutes(app, {
      getProjects: () => [
        { id: 'proj-a', name: 'Project A', slug: 'proj-a' },
        { id: 'proj-b', name: 'Project B', slug: 'proj-b' },
        { id: 'proj-c', name: 'Project C', slug: 'proj-c' },
      ],
      persistencePath: false,
    });
    const srv = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const port = (srv.address() as { port: number }).port;
    const api = (p: string) => `http://127.0.0.1:${port}/api/studio/projects/${p}/databases`;
    try {
      await fetch(`${api('proj-a')}/providers/${POSTGRES_PROVIDER_ID}/install`, { method: 'POST' });
      await fetch(`${api('proj-a')}/providers/${FIRESTORE_PROVIDER_ID}/install`, { method: 'POST' });
      await fetch(`${api('proj-b')}/providers/${POSTGRES_PROVIDER_ID}/install`, { method: 'POST' });
      await fetch(`${api('proj-c')}/providers/${FIRESTORE_PROVIDER_ID}/install`, { method: 'POST' });

      // Disabling PG in Project B must NOT affect Project A or Project C
      await fetch(`${api('proj-b')}/providers/${POSTGRES_PROVIDER_ID}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });

      const a = await (await fetch(`${api('proj-a')}/overview`)).json();
      const b = await (await fetch(`${api('proj-b')}/overview`)).json();
      const c = await (await fetch(`${api('proj-c')}/overview`)).json();

      expect(a.installedProviders.map((p: { providerId: string }) => p.providerId).sort()).toEqual([
        FIRESTORE_PROVIDER_ID,
        POSTGRES_PROVIDER_ID,
      ]);
      expect(a.installedProviders.every((p: { enabled: boolean }) => p.enabled)).toBe(true);

      expect(b.installedProviders).toHaveLength(1);
      expect(b.installedProviders[0].providerId).toBe(POSTGRES_PROVIDER_ID);
      expect(b.installedProviders[0].enabled).toBe(false);

      expect(c.installedProviders).toHaveLength(1);
      expect(c.installedProviders[0].providerId).toBe(FIRESTORE_PROVIDER_ID);
      expect(c.installedProviders[0].enabled).toBe(true);

      // Project C cannot create a PostgreSQL connection because PG is not installed there
      const crossConn = await fetch(`${api('proj-c')}/connections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'cross-pg',
          providerId: POSTGRES_PROVIDER_ID,
          environment: 'development',
          role: 'primary',
          readOnly: false,
          options: { host: 'localhost', database: 'db', port: 5432, sslMode: 'disable' },
        }),
      });
      expect(crossConn.status).toBe(503);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('maps Firestore HTTP 429 to RATE_LIMIT and notes >25 collection sampling cap', async () => {
    let return429OnList = false;
    const mockServer = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url?.includes('/documents/ratelimited')) {
        res.statusCode = 429;
        res.end(JSON.stringify({ error: 'quota exceeded' }));
        return;
      }
      if (req.url?.includes(':listCollectionIds')) {
        if (return429OnList) {
          res.statusCode = 429;
          res.end(JSON.stringify({ error: 'quota exceeded' }));
          return;
        }
        res.end(
          JSON.stringify({
            collectionIds: Array.from({ length: 30 }, (_, i) => `col_${i}`),
            nextPageToken: 'more-collections',
          })
        );
        return;
      }
      res.end(JSON.stringify({ documents: [] }));
    });
    await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', () => resolve()));
    const port = (mockServer.address() as { port: number }).port;
    try {
      const handle = await firestoreDatabaseProvider.createConnection({
        id: 'fs-cap',
        projectId: 'project-default',
        name: 'Firestore Cap',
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
      await expect(
        firestoreDatabaseProvider.executeQuery!(handle, 'ratelimited', [], { maxRows: 5 })
      ).rejects.toMatchObject({ code: 'RATE_LIMIT', status: 429 });

      const schema = await firestoreDatabaseProvider.inspectSchema!(handle);
      expect(schema.collections).toHaveLength(25);
      expect(schema.note).toMatch(/first 25 of 30\+/i);

      return429OnList = true;
      const health = await firestoreDatabaseProvider.healthCheck(handle);
      expect(health.status).toBe('unhealthy');
      expect(health.message).toMatch(/rate limit/i);
    } finally {
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    }
  });
});

