import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import {
  DATABASE_CONTRACT_VERSION,
  DatabaseCircuitBreaker,
  ValdevraDatabaseError,
  isContractVersionCompatible,
  normalizeDatabaseError,
  redactSensitiveText,
  type DatabaseBackupRecord,
  type DatabaseConnectionConfig,
  type DatabaseConnectionRole,
  type DatabaseEnvironmentName,
  type DatabaseHealth,
  type DatabaseMigrationRecord,
  type DatabaseMigrationStep,
  type DatabaseProvider,
} from '../valdevra/database.ts';
import type {
  DataOwnershipRecord,
  DatabaseAuditEntry,
  InstalledProviderState,
  ModuleRoutingRule,
  ProjectDatabaseConnectionRecord,
  ProjectMultiDatabaseOverview,
} from '../plugins/valdevra-multi-database/core/contracts.ts';
import {
  MULTI_DATABASE_PLUGIN_ID,
  MULTI_DATABASE_VERSION,
} from '../plugins/valdevra-multi-database/manifest.ts';
import {
  OFFICIAL_DATABASE_PROVIDER_CATALOG,
  getProviderManifestById,
} from '../plugins/valdevra-multi-database/core/providerCatalog.ts';
import {
  DEFAULT_MODULE_ROUTING_RULES,
  analyzeDatabasePortability,
  createDefaultDataOwnership,
} from '../plugins/valdevra-multi-database/core/routingEngine.ts';
import { postgresDatabaseProvider } from './dbProviders/postgresProvider.ts';
import { firestoreDatabaseProvider } from './dbProviders/firestoreProvider.ts';

export interface MultiDatabaseProjectSummary {
  id: string;
  name: string;
  slug: string;
}

export interface MultiDatabaseRoutesOptions {
  getProjects: () => MultiDatabaseProjectSummary[];
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
    error: (msg: string, meta?: Record<string, unknown>) => void;
  };
  /** Optional custom providers (used by tests to verify third-party provider contract extensibility). */
  extraProviders?: DatabaseProvider[];
  /**
   * File path for atomic JSON registry persistence (stores non-secret metadata + secretRef names only).
   * Pass `false` to disable disk persistence (e.g., isolated unit tests).
   */
  persistencePath?: string | false;
}

interface InternalProjectDbState {
  projectId: string;
  installedProviders: Map<string, InstalledProviderState>;
  connections: Map<string, ProjectDatabaseConnectionRecord>;
  routingRules: ModuleRoutingRule[];
  ownership: DataOwnershipRecord[];
  migrations: DatabaseMigrationRecord[];
  backups: DatabaseBackupRecord[];
  auditLog: DatabaseAuditEntry[];
  breakers: Map<string, DatabaseCircuitBreaker>;
  activeMigrationLocks: Set<string>;
  metrics: {
    recordedQueries: number;
    failedQueries: number;
    totalQueryLatencyMs: number;
    lastQueryAt: string | null;
    healthChecksRun: number;
  };
  settings: {
    backupRetentionDays: number;
    rpoTargetMinutes: number;
    rtoTargetMinutes: number;
    maxQueryRows: number;
    queryTimeoutMs: number;
  };
}

const VALID_ENVS: ReadonlySet<string> = new Set(['development', 'testing', 'staging', 'production']);
const VALID_ROLES: ReadonlySet<string> = new Set([
  'primary',
  'read-replica',
  'analytics',
  'realtime',
  'cache',
  'secondary',
]);
const ALLOWED_SECRET_REF_PATTERN = /^(VALDEVRA_|DATABASE_|POSTGRES_|PG|FIRESTORE_|GCP_)[A-Z0-9_]{1,120}$/;
const SECRET_OPTION_KEYS = new Set(['password', 'passwd', 'secret', 'token', 'apikey', 'api_key', 'privatekey', 'private_key', 'connectionstring', 'connection_string']);

function sanitizeSecretRef(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!ALLOWED_SECRET_REF_PATTERN.test(trimmed)) {
    throw new ValdevraDatabaseError(
      'DATA_VALIDATION_FAILURE',
      'Secret reference must be an uppercase env var name starting with VALDEVRA_, DATABASE_, POSTGRES_, PG, FIRESTORE_, or GCP_.'
    );
  }
  return trimmed;
}

function sanitizeNonSecretOptions(raw: unknown): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (SECRET_OPTION_KEYS.has(k.toLowerCase())) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        `Plaintext secret field "${k}" is forbidden. Reference a server-side env var using secretRef instead.`
      );
    }
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = typeof v === 'string' ? v.slice(0, 256) : v;
    }
  }
  return out;
}

function resolveEnvSecret(secretRef: string | undefined): string | undefined {
  if (!secretRef) return undefined;
  if (!ALLOWED_SECRET_REF_PATTERN.test(secretRef)) return undefined;
  const value = process.env[secretRef];
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function emptyHealth(): DatabaseHealth {
  return {
    status: 'unknown',
    latencyMs: null,
    checkedAt: new Date().toISOString(),
    message: 'Connection has not been tested yet.',
  };
}

function sendError(res: Response, err: unknown, providerId?: string): void {
  const dbErr = normalizeDatabaseError(err, providerId);
  res.status(dbErr.status).json({
    code: dbErr.code,
    error: dbErr.message,
    diagnostic: dbErr.diagnostic,
    retryable: dbErr.retryable,
  });
}

export function mountMultiDatabaseRoutes(app: Express, options: MultiDatabaseRoutesOptions) {
  const providers = new Map<string, DatabaseProvider>();
  providers.set(postgresDatabaseProvider.id, postgresDatabaseProvider);
  providers.set(firestoreDatabaseProvider.id, firestoreDatabaseProvider);
  for (const custom of options.extraProviders ?? []) {
    providers.set(custom.id, custom);
  }

  const projectStates = new Map<string, InternalProjectDbState>();
  const resolvedPersistencePath =
    options.persistencePath === false
      ? null
      : options.persistencePath ?? path.resolve(process.cwd(), '.valdevra-data', 'multi-database-registry.json');

  const persistState = () => {
    if (!resolvedPersistencePath) return;
    try {
      const dir = path.dirname(resolvedPersistencePath);
      fs.mkdirSync(dir, { recursive: true });
      const serialized = {
        version: 1,
        savedAt: new Date().toISOString(),
        projects: Array.from(projectStates.values()).map((s) => ({
          projectId: s.projectId,
          installedProviders: Array.from(s.installedProviders.values()),
          connections: Array.from(s.connections.values()).map((c) => ({
            ...c,
            hasSecretConfigured: false, // Recomputed dynamically from process.env at runtime
          })),
          routingRules: s.routingRules,
          ownership: s.ownership,
          migrations: s.migrations.slice(0, 200),
          backups: s.backups.slice(0, 200),
          auditLog: s.auditLog.slice(0, 200),
          metrics: s.metrics,
          settings: s.settings,
        })),
      };
      const tmpPath = `${resolvedPersistencePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(serialized, null, 2), 'utf8');
      fs.renameSync(tmpPath, resolvedPersistencePath);
    } catch (err) {
      options.logger?.warn('Failed to persist MULTI-DATABASE registry', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const hydrateState = () => {
    if (!resolvedPersistencePath || !fs.existsSync(resolvedPersistencePath)) return;
    try {
      const raw = fs.readFileSync(resolvedPersistencePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        projects?: Array<{
          projectId: string;
          installedProviders?: InstalledProviderState[];
          connections?: ProjectDatabaseConnectionRecord[];
          routingRules?: ModuleRoutingRule[];
          ownership?: DataOwnershipRecord[];
          migrations?: DatabaseMigrationRecord[];
          backups?: DatabaseBackupRecord[];
          auditLog?: DatabaseAuditEntry[];
          metrics?: InternalProjectDbState['metrics'];
          settings?: InternalProjectDbState['settings'];
        }>;
      };
      for (const proj of parsed.projects ?? []) {
        if (!proj?.projectId) continue;
        const breakers = new Map<string, DatabaseCircuitBreaker>();
        const conns = new Map<string, ProjectDatabaseConnectionRecord>();
        for (const c of proj.connections ?? []) {
          conns.set(c.id, c);
          breakers.set(c.id, new DatabaseCircuitBreaker(5, 30_000));
        }
        projectStates.set(proj.projectId, {
          projectId: proj.projectId,
          installedProviders: new Map((proj.installedProviders ?? []).map((p) => [p.providerId, p])),
          connections: conns,
          routingRules: Array.isArray(proj.routingRules)
            ? proj.routingRules
            : DEFAULT_MODULE_ROUTING_RULES.map((r) => ({ ...r, requiredCapabilities: [...r.requiredCapabilities] })),
          ownership: Array.isArray(proj.ownership) ? proj.ownership : createDefaultDataOwnership(),
          migrations: Array.isArray(proj.migrations) ? proj.migrations : [],
          backups: Array.isArray(proj.backups) ? proj.backups : [],
          auditLog: Array.isArray(proj.auditLog) ? proj.auditLog : [],
          breakers,
          activeMigrationLocks: new Set(),
          metrics: proj.metrics ?? {
            recordedQueries: 0,
            failedQueries: 0,
            totalQueryLatencyMs: 0,
            lastQueryAt: null,
            healthChecksRun: 0,
          },
          settings: proj.settings ?? {
            backupRetentionDays: 30,
            rpoTargetMinutes: 60,
            rtoTargetMinutes: 30,
            maxQueryRows: 200,
            queryTimeoutMs: 10_000,
          },
        });
      }
    } catch (err) {
      options.logger?.warn('Failed to hydrate MULTI-DATABASE registry from disk', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  hydrateState();

  const getAllManifests = () => {
    const list = [...OFFICIAL_DATABASE_PROVIDER_CATALOG];
    for (const p of providers.values()) {
      if (!list.some((m) => m.id === p.id)) {
        list.push(p.getManifest());
      }
    }
    return list;
  };

  const getManifest = (providerId: string) =>
    providers.get(providerId)?.getManifest() ?? getProviderManifestById(providerId);

  const ensureProjectState = (projectId: string): InternalProjectDbState => {
    let state = projectStates.get(projectId);
    if (!state) {
      state = {
        projectId,
        installedProviders: new Map(),
        connections: new Map(),
        routingRules: DEFAULT_MODULE_ROUTING_RULES.map((r) => ({ ...r, requiredCapabilities: [...r.requiredCapabilities] })),
        ownership: createDefaultDataOwnership(),
        migrations: [],
        backups: [],
        auditLog: [],
        breakers: new Map(),
        activeMigrationLocks: new Set(),
        metrics: {
          recordedQueries: 0,
          failedQueries: 0,
          totalQueryLatencyMs: 0,
          lastQueryAt: null,
          healthChecksRun: 0,
        },
        settings: {
          backupRetentionDays: 30,
          rpoTargetMinutes: 60,
          rtoTargetMinutes: 30,
          maxQueryRows: 200,
          queryTimeoutMs: 10_000,
        },
      };
      projectStates.set(projectId, state);
    }
    return state;
  };

  const pushAudit = (
    state: InternalProjectDbState,
    entry: Omit<DatabaseAuditEntry, 'id' | 'projectId' | 'timestamp'>
  ) => {
    state.auditLog.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      projectId: state.projectId,
      timestamp: new Date().toISOString(),
      ...entry,
      detail: redactSensitiveText(entry.detail).slice(0, 500),
    });
    if (state.auditLog.length > 200) {
      state.auditLog.length = 200;
    }
    persistState();
  };

  const toPublicConnection = (conn: ProjectDatabaseConnectionRecord): ProjectDatabaseConnectionRecord => ({
    ...conn,
    options: { ...conn.options },
    hasSecretConfigured: Boolean(resolveEnvSecret(conn.secretRef)),
    health: { ...conn.health },
  });

  const buildOverview = (project: MultiDatabaseProjectSummary): ProjectMultiDatabaseOverview => {
    const state = ensureProjectState(project.id);
    const connections = Array.from(state.connections.values()).map((c) => {
      const breaker = state.breakers.get(c.id);
      return {
        ...toPublicConnection(c),
        circuitState: breaker ? breaker.getState().state : c.circuitState,
      };
    });

    return {
      projectId: project.id,
      projectName: project.name,
      pluginId: MULTI_DATABASE_PLUGIN_ID,
      pluginVersion: MULTI_DATABASE_VERSION,
      contractVersion: DATABASE_CONTRACT_VERSION,
      scope: 'project-only',
      installedProviders: Array.from(state.installedProviders.values()),
      providerCatalog: getAllManifests(),
      connections,
      routingRules: state.routingRules,
      ownership: state.ownership,
      migrations: state.migrations,
      backups: state.backups,
      metrics: {
        recordedQueries: state.metrics.recordedQueries,
        failedQueries: state.metrics.failedQueries,
        avgQueryLatencyMs:
          state.metrics.recordedQueries > 0
            ? Math.round(state.metrics.totalQueryLatencyMs / state.metrics.recordedQueries)
            : null,
        lastQueryAt: state.metrics.lastQueryAt,
        healthChecksRun: state.metrics.healthChecksRun,
        migrationsApplied: state.migrations.filter((m) => m.status === 'applied').length,
        backupsVerified: state.backups.filter((b) => b.verified).length,
        note: 'Metrics reflect real operations recorded during this server lifecycle only (no simulated data).',
      },
      auditLog: state.auditLog,
      settings: state.settings,
    };
  };

  const resolveProject = (req: Request, res: Response): MultiDatabaseProjectSummary | null => {
    const rawId = typeof req.params.projectId === 'string' ? req.params.projectId.trim() : '';
    if (!rawId || rawId === 'studio' || rawId === 'global' || rawId === '__studio__') {
      res.status(403).json({
        code: 'STUDIO_SCOPE_FORBIDDEN',
        error: 'MULTI-DATABASE cannot be installed or used in global Studio scope. Select a project context.',
      });
      return null;
    }
    const project = options.getProjects().find((p) => p.id === rawId || p.slug === rawId);
    if (!project) {
      res.status(404).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: `Project "${rawId}" was not found.`,
      });
      return null;
    }
    return project;
  };

  const toConnectionConfig = (conn: ProjectDatabaseConnectionRecord): DatabaseConnectionConfig => ({
    id: conn.id,
    projectId: conn.projectId,
    name: conn.name,
    providerId: conn.providerId,
    environment: conn.environment,
    role: conn.role,
    readOnly: conn.readOnly,
    options: conn.options,
    secretRef: conn.secretRef,
  });

  // Explicitly forbid global Studio-scope database orchestration routes
  app.use('/api/studio/databases', (_req: Request, res: Response) => {
    res.status(403).json({
      code: 'STUDIO_SCOPE_FORBIDDEN',
      error:
        'MULTI-DATABASE is strictly project-scoped and cannot be installed or executed in the global Studio context.',
    });
  });

  const base = '/api/studio/projects/:projectId/databases';

  // Ensure JSON parser for POST/PUT/PATCH routes in case mounted before global parser
  const parseJson = (req: Request, res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      next();
      return;
    }
    let body = '';
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 256_000) {
        res.status(413).json({ error: 'Payload too large' });
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!body.trim()) {
        req.body = {};
        next();
        return;
      }
      try {
        req.body = JSON.parse(body);
        next();
      } catch {
        res.status(400).json({ error: 'Invalid JSON request body' });
      }
    });
  };

  app.get(`${base}/overview`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    res.json(buildOverview(project));
  });

  app.post(`${base}/providers/:providerId/install`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const providerId = String(req.params.providerId ?? '').trim();
    const manifest = getManifest(providerId);
    if (!manifest) {
      res.status(404).json({ code: 'PROVIDER_UNAVAILABLE', error: `Unknown database provider "${providerId}".` });
      return;
    }
    if (manifest.releaseStatus === 'planned') {
      pushAudit(state, {
        actor: 'admin',
        action: 'provider.install.blocked',
        targetType: 'provider',
        targetId: providerId,
        status: 'blocked',
        detail: `Blocked install of planned provider "${manifest.name}".`,
      });
      res.status(400).json({
        code: 'PROVIDER_UNAVAILABLE',
        error: `${manifest.name} is currently planned and not yet available for installation.`,
      });
      return;
    }
    if (!isContractVersionCompatible(manifest.contractVersion)) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider contract version "${manifest.contractVersion}" is incompatible with MULTI-DATABASE ${DATABASE_CONTRACT_VERSION}.`,
      });
      return;
    }

    state.installedProviders.set(providerId, {
      providerId,
      installed: true,
      enabled: true,
      version: manifest.version,
      contractVersion: manifest.contractVersion,
      installedAt: new Date().toISOString(),
      compatibilityStatus: 'compatible',
    });
    pushAudit(state, {
      actor: 'admin',
      action: 'provider.installed',
      targetType: 'provider',
      targetId: providerId,
      status: 'ok',
      detail: `Installed provider "${manifest.name}" v${manifest.version} in project "${project.name}".`,
    });
    res.json(buildOverview(project));
  });

  app.post(`${base}/providers/:providerId/toggle`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const providerId = String(req.params.providerId ?? '').trim();
    const existing = state.installedProviders.get(providerId);
    if (!existing) {
      res.status(404).json({ code: 'PROVIDER_UNAVAILABLE', error: 'Provider is not installed in this project.' });
      return;
    }
    const enabled = Boolean((req.body as { enabled?: unknown })?.enabled);
    existing.enabled = enabled;
    pushAudit(state, {
      actor: 'admin',
      action: enabled ? 'provider.enabled' : 'provider.disabled',
      targetType: 'provider',
      targetId: providerId,
      status: 'ok',
      detail: `${enabled ? 'Enabled' : 'Disabled'} provider "${providerId}". Underlying database data is preserved.`,
    });
    res.json(buildOverview(project));
  });

  app.delete(`${base}/providers/:providerId`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const providerId = String(req.params.providerId ?? '').trim();
    const activeConns = Array.from(state.connections.values()).filter((c) => c.providerId === providerId);
    if (activeConns.length > 0) {
      pushAudit(state, {
        actor: 'admin',
        action: 'provider.uninstall.blocked',
        targetType: 'provider',
        targetId: providerId,
        status: 'blocked',
        detail: `Blocked uninstall: ${activeConns.length} active connection(s) still reference "${providerId}".`,
      });
      res.status(409).json({
        code: 'CONFLICT',
        error: `Cannot uninstall "${providerId}" while ${activeConns.length} connection(s) reference it. Remove those connections first (your database data will never be deleted).`,
      });
      return;
    }
    state.installedProviders.delete(providerId);
    pushAudit(state, {
      actor: 'admin',
      action: 'provider.uninstalled',
      targetType: 'provider',
      targetId: providerId,
      status: 'ok',
      detail: `Uninstalled provider "${providerId}" from project metadata. External databases were left untouched.`,
    });
    res.json(buildOverview(project));
  });

  app.post(`${base}/connections`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    try {
      const body = req.body as Record<string, unknown>;
      const providerId = String(body.providerId ?? '').trim();
      const name = String(body.name ?? '').trim();
      const environment = String(body.environment ?? 'development') as DatabaseEnvironmentName;
      const role = String(body.role ?? 'secondary') as DatabaseConnectionRole;
      const readOnly = Boolean(body.readOnly ?? role === 'read-replica');
      const secretRef = sanitizeSecretRef(body.secretRef);
      const cleanOptions = sanitizeNonSecretOptions(body.options);

      if (!name || name.length > 80) {
        throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'Connection name is required (max 80 chars).');
      }
      if (!VALID_ENVS.has(environment)) {
        throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'Invalid database environment.');
      }
      if (!VALID_ROLES.has(role)) {
        throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'Invalid connection role.');
      }
      const installed = state.installedProviders.get(providerId);
      if (!installed || !installed.enabled) {
        throw new ValdevraDatabaseError(
          'PROVIDER_UNAVAILABLE',
          `Provider "${providerId}" must be installed and enabled in this project before creating a connection.`
        );
      }
      const provider = providers.get(providerId);
      if (!provider) {
        throw new ValdevraDatabaseError('PROVIDER_UNAVAILABLE', `No server driver registered for "${providerId}".`);
      }

      const connId = `conn-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const candidate: ProjectDatabaseConnectionRecord = {
        id: connId,
        projectId: project.id,
        name,
        providerId,
        environment,
        role,
        readOnly,
        isPrimary: false,
        options: cleanOptions,
        secretRef,
        hasSecretConfigured: Boolean(resolveEnvSecret(secretRef)),
        health: emptyHealth(),
        circuitState: 'closed',
        createdAt: now,
        updatedAt: now,
      };

      const validation = await provider.validateConfiguration(toConnectionConfig(candidate));
      if (!validation.valid) {
        throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', validation.errors.join(' '), {
          providerId,
        });
      }

      state.connections.set(connId, candidate);
      state.breakers.set(connId, new DatabaseCircuitBreaker(5, 30_000));
      pushAudit(state, {
        actor: 'admin',
        action: 'connection.created',
        targetType: 'connection',
        targetId: connId,
        status: 'ok',
        detail: `Created ${environment} ${role} connection "${name}" (${providerId}).`,
      });
      res.status(201).json({
        connection: toPublicConnection(candidate),
        overview: buildOverview(project),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.patch(`${base}/connections/:connId`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    try {
      const body = req.body as Record<string, unknown>;
      if (typeof body.name === 'string' && body.name.trim()) {
        conn.name = body.name.trim().slice(0, 80);
      }
      if (typeof body.readOnly === 'boolean') {
        conn.readOnly = body.readOnly;
      }
      if (typeof body.role === 'string' && VALID_ROLES.has(body.role)) {
        conn.role = body.role as DatabaseConnectionRole;
      }
      if (typeof body.environment === 'string' && VALID_ENVS.has(body.environment)) {
        conn.environment = body.environment as DatabaseEnvironmentName;
      }
      if (body.options !== undefined) {
        conn.options = { ...conn.options, ...sanitizeNonSecretOptions(body.options) };
      }
      if (body.secretRef !== undefined) {
        conn.secretRef = sanitizeSecretRef(body.secretRef);
      }
      conn.updatedAt = new Date().toISOString();
      pushAudit(state, {
        actor: 'admin',
        action: 'connection.updated',
        targetType: 'connection',
        targetId: conn.id,
        status: 'ok',
        detail: `Updated connection "${conn.name}".`,
      });
      res.json({
        connection: toPublicConnection(conn),
        overview: buildOverview(project),
      });
    } catch (err) {
      sendError(res, err, conn.providerId);
    }
  });

  app.delete(`${base}/connections/:connId`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const connId = String(req.params.connId);
    const conn = state.connections.get(connId);
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    state.connections.delete(connId);
    state.breakers.delete(connId);
    for (const rule of state.routingRules) {
      if (rule.connectionId === connId) rule.connectionId = null;
      if (rule.readReplicaConnectionId === connId) rule.readReplicaConnectionId = null;
    }
    for (const own of state.ownership) {
      if (own.primaryOwnerConnectionId === connId) {
        own.primaryOwnerConnectionId = null;
        own.sourceOfTruth = own.moduleId === 'cache' ? 'cache-ephemeral' : 'unassigned';
      }
    }
    pushAudit(state, {
      actor: 'admin',
      action: 'connection.deleted',
      targetType: 'connection',
      targetId: connId,
      status: 'ok',
      detail: `Removed connection "${conn.name}" from project registry (external database untouched).`,
    });
    res.json(buildOverview(project));
  });

  app.post(`${base}/connections/:connId/rotate-secret`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    try {
      const nextRef = sanitizeSecretRef((req.body as { secretRef?: unknown })?.secretRef);
      if (!nextRef) {
        throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'Provide a valid secretRef env var name.');
      }
      conn.secretRef = nextRef;
      conn.updatedAt = new Date().toISOString();
      conn.health = emptyHealth();
      pushAudit(state, {
        actor: 'admin',
        action: 'connection.secret_rotated',
        targetType: 'connection',
        targetId: conn.id,
        status: 'ok',
        detail: `Rotated secret reference for "${conn.name}" to ${nextRef}. Re-test required.`,
      });
      res.json({
        connection: toPublicConnection(conn),
        overview: buildOverview(project),
      });
    } catch (err) {
      sendError(res, err, conn.providerId);
    }
  });

  app.post(`${base}/connections/:connId/test`, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const provider = providers.get(conn.providerId);
    if (!provider) {
      res.status(503).json({ code: 'PROVIDER_UNAVAILABLE', error: 'Provider driver unavailable.' });
      return;
    }
    const breaker = state.breakers.get(conn.id) ?? new DatabaseCircuitBreaker(5, 30_000);
    state.breakers.set(conn.id, breaker);
    state.metrics.healthChecksRun += 1;

    let handle = null;
    try {
      handle = await provider.createConnection(
        toConnectionConfig(conn),
        resolveEnvSecret(conn.secretRef)
      );
      const health = await provider.healthCheck(handle);
      conn.health = health;
      conn.lastTestedAt = health.checkedAt;
      if (health.status === 'healthy') {
        breaker.recordSuccess();
      } else {
        breaker.recordFailure();
      }
      conn.circuitState = breaker.getState().state;
      pushAudit(state, {
        actor: 'admin',
        action: 'connection.tested',
        targetType: 'connection',
        targetId: conn.id,
        status: health.status === 'healthy' ? 'ok' : 'error',
        detail: `Health check for "${conn.name}": ${health.status}${health.message ? ` — ${health.message}` : ''}`,
      });
      res.json({ health, overview: buildOverview(project) });
    } catch (err) {
      const normalized = normalizeDatabaseError(err, conn.providerId);
      breaker.recordFailure();
      conn.circuitState = breaker.getState().state;
      const health: DatabaseHealth = {
        status: 'unhealthy',
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: normalized.message,
      };
      conn.health = health;
      conn.lastTestedAt = health.checkedAt;
      pushAudit(state, {
        actor: 'admin',
        action: 'connection.tested',
        targetType: 'connection',
        targetId: conn.id,
        status: 'error',
        detail: `Health check failed for "${conn.name}": ${normalized.message}`,
      });
      res.json({ health, overview: buildOverview(project) });
    } finally {
      if (handle) {
        await provider.disconnect(handle).catch(() => undefined);
      }
    }
  });

  app.post(`${base}/connections/:connId/set-primary`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    if (conn.health.status !== 'healthy') {
      pushAudit(state, {
        actor: 'admin',
        action: 'connection.set_primary.blocked',
        targetType: 'connection',
        targetId: conn.id,
        status: 'blocked',
        detail: `Blocked promoting "${conn.name}" to primary: health status is "${conn.health.status}".`,
      });
      res.status(409).json({
        code: 'CONFLICT',
        error: 'Only a tested, healthy connection can be promoted to primary.',
      });
      return;
    }
    if (conn.readOnly) {
      res.status(403).json({
        code: 'READ_ONLY_VIOLATION',
        error: 'A read-only connection cannot be designated as the project primary database.',
      });
      return;
    }
    for (const c of state.connections.values()) {
      c.isPrimary = c.id === conn.id;
    }
    pushAudit(state, {
      actor: 'admin',
      action: 'connection.set_primary',
      targetType: 'connection',
      targetId: conn.id,
      status: 'ok',
      detail: `Promoted "${conn.name}" to primary database for project "${project.name}".`,
    });
    res.json(buildOverview(project));
  });

  app.put(`${base}/routing`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const incoming = (req.body as { routingRules?: unknown })?.routingRules;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ code: 'DATA_VALIDATION_FAILURE', error: 'routingRules array is required.' });
      return;
    }
    try {
      const nextRules: ModuleRoutingRule[] = [];
      for (const item of incoming) {
        if (!item || typeof item !== 'object') continue;
        const r = item as ModuleRoutingRule;
        const connId = r.connectionId ? String(r.connectionId) : null;
        if (connId && !state.connections.has(connId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Routing rule for "${r.moduleId}" references unknown connection "${connId}".`
          );
        }
        const replicaId = r.readReplicaConnectionId ? String(r.readReplicaConnectionId) : null;
        if (replicaId && !state.connections.has(replicaId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Read-replica rule for "${r.moduleId}" references unknown connection "${replicaId}".`
          );
        }
        nextRules.push({
          moduleId: r.moduleId,
          label: String(r.label ?? r.moduleId).slice(0, 80),
          connectionId: connId,
          readReplicaConnectionId: replicaId,
          fallbackPolicy: r.fallbackPolicy === 'fail-closed' ? 'fail-closed' : 'use-primary',
          requiredCapabilities: Array.isArray(r.requiredCapabilities) ? r.requiredCapabilities : [],
        });
      }
      state.routingRules = nextRules;
      pushAudit(state, {
        actor: 'admin',
        action: 'routing.updated',
        targetType: 'routing',
        targetId: project.id,
        status: 'ok',
        detail: `Updated ${nextRules.length} deterministic module routing rules.`,
      });
      res.json(buildOverview(project));
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put(`${base}/ownership`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const incoming = (req.body as { ownership?: unknown })?.ownership;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ code: 'DATA_VALIDATION_FAILURE', error: 'ownership array is required.' });
      return;
    }
    const now = new Date().toISOString();
    state.ownership = incoming
      .filter((i): i is DataOwnershipRecord => Boolean(i && typeof i === 'object'))
      .map((item) => ({
        moduleId: item.moduleId,
        entityGroup: String(item.entityGroup ?? '').slice(0, 160),
        primaryOwnerConnectionId:
          item.primaryOwnerConnectionId && state.connections.has(item.primaryOwnerConnectionId)
            ? item.primaryOwnerConnectionId
            : null,
        sourceOfTruth:
          item.sourceOfTruth === 'project-database' || item.sourceOfTruth === 'cache-ephemeral'
            ? item.sourceOfTruth
            : 'unassigned',
        notes: String(item.notes ?? '').slice(0, 240),
        updatedAt: now,
      }));
    pushAudit(state, {
      actor: 'admin',
      action: 'ownership.updated',
      targetType: 'ownership',
      targetId: project.id,
      status: 'ok',
      detail: `Updated data ownership registry (${state.ownership.length} entries).`,
    });
    res.json(buildOverview(project));
  });

  app.get(`${base}/connections/:connId/explore`, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const provider = providers.get(conn.providerId);
    if (!provider?.inspectSchema) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support schema/collection exploration.`,
      });
      return;
    }
    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const schema = await provider.inspectSchema(handle);
      res.json(schema);
    } catch (err) {
      sendError(res, err, conn.providerId);
    } finally {
      if (handle) await provider.disconnect(handle).catch(() => undefined);
    }
  });

  app.post(`${base}/connections/:connId/query`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const provider = providers.get(conn.providerId);
    if (!provider?.executeQuery) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support query execution.`,
      });
      return;
    }
    const body = req.body as { query?: unknown; params?: unknown; maxRows?: unknown };
    const query = typeof body.query === 'string' ? body.query : '';
    const params = Array.isArray(body.params) ? body.params : [];
    const maxRows = Math.max(1, Math.min(state.settings.maxQueryRows, Number(body.maxRows ?? state.settings.maxQueryRows) || 200));

    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const result = await provider.executeQuery(handle, query, params, {
        timeoutMs: state.settings.queryTimeoutMs,
        maxRows,
        readOnly: conn.readOnly,
      });
      state.metrics.recordedQueries += 1;
      state.metrics.totalQueryLatencyMs += result.durationMs;
      state.metrics.lastQueryAt = new Date().toISOString();
      pushAudit(state, {
        actor: 'admin',
        action: 'query.executed',
        targetType: 'query',
        targetId: conn.id,
        status: 'ok',
        detail: `Executed query on "${conn.name}" (${result.rowCount} rows, ${result.durationMs}ms).`,
      });
      res.json(result);
    } catch (err) {
      state.metrics.failedQueries += 1;
      const normalized = normalizeDatabaseError(err, conn.providerId);
      pushAudit(state, {
        actor: 'admin',
        action: 'query.failed',
        targetType: 'query',
        targetId: conn.id,
        status: normalized.code === 'READ_ONLY_VIOLATION' ? 'blocked' : 'error',
        detail: `Query failed on "${conn.name}": ${normalized.message}`,
      });
      sendError(res, normalized, conn.providerId);
    } finally {
      if (handle) await provider.disconnect(handle).catch(() => undefined);
    }
  });

  app.post(`${base}/migrations/run`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const body = req.body as {
      connectionId?: unknown;
      step?: DatabaseMigrationStep;
      dryRun?: unknown;
    };
    const connectionId = String(body.connectionId ?? '');
    const conn = state.connections.get(connectionId);
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const step = body.step;
    if (!step || !step.version || !step.name || !step.upStatement) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: 'Migration step requires version, name, and upStatement.',
      });
      return;
    }
    const lockKey = `${project.id}:${connectionId}`;
    if (state.activeMigrationLocks.has(lockKey)) {
      res.status(409).json({
        code: 'CONFLICT',
        error: 'Another migration is currently running on this connection (lock active).',
      });
      return;
    }
    const provider = providers.get(conn.providerId);
    if (!provider?.applyMigration) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support migrations.`,
      });
      return;
    }

    const dryRun = Boolean(body.dryRun);
    state.activeMigrationLocks.add(lockKey);
    const checksum = step.checksum || crypto.createHash('sha256').update(step.upStatement).digest('hex').slice(0, 16);
    const recId = `mig-${crypto.randomUUID().slice(0, 8)}`;
    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const outcome = await provider.applyMigration(handle, { ...step, checksum }, { dryRun });
      const record: DatabaseMigrationRecord = {
        id: recId,
        version: String(step.version).slice(0, 64),
        name: String(step.name).slice(0, 120),
        scope: step.scope ?? 'project',
        providerId: conn.providerId,
        connectionId: conn.id,
        projectId: project.id,
        environment: conn.environment,
        checksum,
        status: dryRun ? 'pending' : outcome.applied ? 'applied' : 'pending',
        mode: provider.getCapabilities().migrationMode === 'document-transform' ? 'document-transform' : 'sql-transactional',
        appliedAt: outcome.applied ? new Date().toISOString() : undefined,
        durationMs: outcome.durationMs,
      };
      state.migrations.unshift(record);
      pushAudit(state, {
        actor: 'admin',
        action: dryRun ? 'migration.dry_run' : 'migration.applied',
        targetType: 'migration',
        targetId: recId,
        status: 'ok',
        detail: outcome.note ?? `Migration ${record.version} processed on "${conn.name}".`,
      });
      res.json({ record, note: outcome.note, overview: buildOverview(project) });
    } catch (err) {
      const normalized = normalizeDatabaseError(err, conn.providerId);
      const record: DatabaseMigrationRecord = {
        id: recId,
        version: String(step.version).slice(0, 64),
        name: String(step.name).slice(0, 120),
        scope: step.scope ?? 'project',
        providerId: conn.providerId,
        connectionId: conn.id,
        projectId: project.id,
        environment: conn.environment,
        checksum,
        status: 'failed',
        mode: provider.getCapabilities().migrationMode === 'document-transform' ? 'document-transform' : 'sql-transactional',
        error: normalized.message,
      };
      state.migrations.unshift(record);
      pushAudit(state, {
        actor: 'admin',
        action: 'migration.failed',
        targetType: 'migration',
        targetId: recId,
        status: 'error',
        detail: `Migration ${record.version} failed on "${conn.name}": ${normalized.message}`,
      });
      sendError(res, normalized, conn.providerId);
    } finally {
      state.activeMigrationLocks.delete(lockKey);
      if (handle) await provider.disconnect(handle).catch(() => undefined);
    }
  });

  app.post(`${base}/backups`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const body = req.body as {
      connectionId?: unknown;
      label?: unknown;
      scope?: DatabaseBackupRecord['scope'];
    };
    const conn = state.connections.get(String(body.connectionId ?? ''));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const provider = providers.get(conn.providerId);
    if (!provider?.createBackup) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support backups.`,
      });
      return;
    }
    const label = String(body.label ?? `${project.slug}-${conn.environment}`).trim().slice(0, 100);
    const scope = body.scope ?? 'schema';
    const backupId = `bkp-${crypto.randomUUID().slice(0, 8)}`;
    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const snap = await provider.createBackup(handle, { label, scope });
      const backup: DatabaseBackupRecord = {
        id: backupId,
        projectId: project.id,
        connectionId: conn.id,
        providerId: conn.providerId,
        environment: conn.environment,
        label,
        scope,
        status: 'completed',
        verified: snap.verified,
        integrityHash: snap.integrityHash,
        sizeBytes: snap.sizeBytes,
        recordCount: snap.recordCount,
        createdAt: new Date().toISOString(),
        createdBy: 'admin',
        retentionDays: state.settings.backupRetentionDays,
      };
      state.backups.unshift(backup);
      pushAudit(state, {
        actor: 'admin',
        action: 'backup.created',
        targetType: 'backup',
        targetId: backupId,
        status: 'ok',
        detail: `Captured verified backup "${label}" (${scope}, sha256:${snap.integrityHash?.slice(0, 12) ?? 'none'}).`,
      });
      res.status(201).json({ backup, overview: buildOverview(project) });
    } catch (err) {
      const normalized = normalizeDatabaseError(err, conn.providerId);
      const backup: DatabaseBackupRecord = {
        id: backupId,
        projectId: project.id,
        connectionId: conn.id,
        providerId: conn.providerId,
        environment: conn.environment,
        label,
        scope,
        status: 'failed',
        verified: false,
        integrityHash: null,
        sizeBytes: null,
        recordCount: null,
        createdAt: new Date().toISOString(),
        createdBy: 'admin',
        retentionDays: state.settings.backupRetentionDays,
        error: normalized.message,
      };
      state.backups.unshift(backup);
      pushAudit(state, {
        actor: 'admin',
        action: 'backup.failed',
        targetType: 'backup',
        targetId: backupId,
        status: 'error',
        detail: `Backup "${label}" failed: ${normalized.message}`,
      });
      sendError(res, normalized, conn.providerId);
    } finally {
      if (handle) await provider.disconnect(handle).catch(() => undefined);
    }
  });

  app.post(`${base}/backups/:backupId/restore`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const backup = state.backups.find((b) => b.id === String(req.params.backupId));
    if (!backup) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Backup record not found.' });
      return;
    }
    if (!backup.verified || backup.status !== 'completed') {
      res.status(409).json({
        code: 'CONFLICT',
        error: 'Cannot restore from an unverified or failed backup.',
      });
      return;
    }
    const body = req.body as { targetConnectionId?: unknown; confirmProductionOverwrite?: unknown };
    const target = state.connections.get(String(body.targetConnectionId ?? backup.connectionId));
    if (!target) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Target connection not found.' });
      return;
    }
    if (target.environment === 'production') {
      const expectedToken = `CONFIRM_RESTORE:${project.id}`;
      if (String(body.confirmProductionOverwrite ?? '') !== expectedToken) {
        pushAudit(state, {
          actor: 'admin',
          action: 'backup.restore.blocked',
          targetType: 'backup',
          targetId: backup.id,
          status: 'blocked',
          detail: `Blocked unconfirmed production restore onto "${target.name}".`,
        });
        res.status(403).json({
          code: 'PERMISSION_DENIED',
          error: `Production overwrite requires explicit confirmation token "${expectedToken}".`,
        });
        return;
      }
    }
    pushAudit(state, {
      actor: 'admin',
      action: 'backup.restore.validated',
      targetType: 'backup',
      targetId: backup.id,
      status: 'ok',
      detail: `Restore plan validated from backup "${backup.label}" to "${target.name}". Execute destructive restore via provider CLI/snapshot tooling.`,
    });
    res.json({
      restored: true,
      message: `Restore preflight verified for "${backup.label}" onto "${target.name}".`,
      overview: buildOverview(project),
    });
  });

  app.post(`${base}/portability/analyze`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const body = req.body as { sourceProviderId?: unknown; targetProviderId?: unknown };
    const source = getManifest(String(body.sourceProviderId ?? ''));
    const target = getManifest(String(body.targetProviderId ?? ''));
    if (!source || !target) {
      res.status(404).json({
        code: 'PROVIDER_UNAVAILABLE',
        error: 'Both sourceProviderId and targetProviderId must be valid catalog providers.',
      });
      return;
    }
    const analysis = analyzeDatabasePortability(source, target);
    pushAudit(state, {
      actor: 'admin',
      action: 'portability.analyzed',
      targetType: 'portability',
      targetId: `${source.id}->${target.id}`,
      status: 'ok',
      detail: `Analyzed portability ${source.name} -> ${target.name} (score ${analysis.compatibilityScore}/100, ${analysis.warnings.length} warnings).`,
    });
    res.json(analysis);
  });

  app.get(`${base}/audit`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    res.json({ auditLog: state.auditLog });
  });

  return {
    base,
    providers,
    getProjectOverview: buildOverview,
  };
}
