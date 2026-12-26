import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import type { ProjectPermission } from '../../packages/cms/projects/src/index.ts';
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
  resolveModuleConnection,
} from '../plugins/valdevra-multi-database/core/routingEngine.ts';
import { postgresDatabaseProvider } from './dbProviders/postgresProvider.ts';
import { firestoreDatabaseProvider } from './dbProviders/firestoreProvider.ts';
import { PostgresCmsRepository } from './cmsRepositories/postgresCmsRepository.ts';
import { FirestoreCmsRepository } from './cmsRepositories/firestoreCmsRepository.ts';
import {
  inspectProjectCmsRouting,
  readProjectCmsModule,
  runProjectCmsSync,
} from './cmsRepositories/repositoryManager.ts';
import {
  CMS_READ_MODES,
  CMS_REPOSITORY_MODULE_IDS,
  type CmsReadMode,
  type CmsRepositoryModuleId,
  type ProjectCmsRepository,
  type ProjectCmsSnapshot,
} from './cmsRepositories/types.ts';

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
  /**
   * Optional verified authentication/RBAC gate wired from Studio projects store.
   * When omitted (legacy isolated tests), requests record actor as 'system'.
   */
  authorizeProjectPermission?: (
    req: Request,
    res: Response,
    projectId: string,
    permission: ProjectPermission
  ) => { ok: true; actorId: string } | { ok: false };
  /** Provides current project-scoped Studio CMS records for Phase 6 dry-run/apply sync. */
  getProjectCmsSnapshot?: (projectId: string) => ProjectCmsSnapshot | null;
  /** Optional custom repository factory (used by automated tests without live DB servers). */
  createCmsRepository?: (
    projectId: string,
    conn: ProjectDatabaseConnectionRecord
  ) => Promise<ProjectCmsRepository>;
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
  cmsReadModes: Partial<Record<CmsRepositoryModuleId, CmsReadMode>>;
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
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_MODULE_IDS = new Set<string>(DEFAULT_MODULE_ROUTING_RULES.map((r) => r.moduleId));
const VALID_BACKUP_SCOPES: ReadonlySet<string> = new Set(['full', 'schema', 'content', 'collections']);

function parseSafeJson(raw: string): unknown {
  return JSON.parse(raw, (key, value) => {
    if (FORBIDDEN_JSON_KEYS.has(key)) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        `Forbidden JSON property "${key}" rejected.`
      );
    }
    return value;
  });
}

function hasForbiddenKeys(value: unknown, depth = 0): boolean {
  if (!value || typeof value !== 'object' || depth > 20) return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeys(item, depth + 1));
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) return true;
    if (hasForbiddenKeys(obj[key], depth + 1)) return true;
  }
  return false;
}

function parseBoundedInt(raw: unknown, fallback: number, min: number, max: number, label: string): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new ValdevraDatabaseError(
      'DATA_VALIDATION_FAILURE',
      `${label} must be an integer between ${min} and ${max}.`
    );
  }
  return num;
}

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
          cmsReadModes: s.cmsReadModes,
          metrics: s.metrics,
          settings: s.settings,
        })),
      };
      const tmpPath = `${resolvedPersistencePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      try {
        fs.writeFileSync(tmpPath, JSON.stringify(serialized, null, 2), { encoding: 'utf8', mode: 0o600 });
        fs.renameSync(tmpPath, resolvedPersistencePath);
      } catch (writeErr) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
        throw writeErr;
      }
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
      const parsed = parseSafeJson(raw) as {
        projects?: Array<{
          projectId: string;
          installedProviders?: InstalledProviderState[];
          connections?: ProjectDatabaseConnectionRecord[];
          routingRules?: ModuleRoutingRule[];
          ownership?: DataOwnershipRecord[];
          migrations?: DatabaseMigrationRecord[];
          backups?: DatabaseBackupRecord[];
          auditLog?: DatabaseAuditEntry[];
          cmsReadModes?: Partial<Record<CmsRepositoryModuleId, CmsReadMode>>;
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
          cmsReadModes: proj.cmsReadModes && typeof proj.cmsReadModes === 'object' ? proj.cmsReadModes : {},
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
        cmsReadModes: {},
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
  const actorStorage = new AsyncLocalStorage<string>();
  const currentActor = (): string => actorStorage.getStore() ?? 'system';

  if (options.authorizeProjectPermission) {
    app.use(base, (req: Request, res: Response, next: NextFunction) => {
      const projectId = String(req.params.projectId ?? '').trim();
      const subPath = req.path || '';
      const method = req.method.toUpperCase();
      let requiredPermission: ProjectPermission = 'projects:settings:write';
      if (method === 'GET' || method === 'HEAD') {
        requiredPermission = 'projects:settings:read';
      } else if (subPath.includes('/backups')) {
        requiredPermission = 'projects:backups:manage';
      }
      const auth = options.authorizeProjectPermission!(req, res, projectId, requiredPermission);
      if (!auth.ok) return;
      actorStorage.run(auth.actorId, () => next());
    });
  }

  // Ensure JSON parser for POST/PUT/PATCH routes in case mounted before global parser
  const parseJson = (req: Request, res: Response, next: NextFunction) => {
    const savedActor = actorStorage.getStore();
    const continueWithActor = () => {
      if (savedActor !== undefined) {
        actorStorage.run(savedActor, () => next());
      } else {
        next();
      }
    };
    if (req.body && typeof req.body === 'object') {
      if (hasForbiddenKeys(req.body)) {
        res.status(400).json({
          code: 'DATA_VALIDATION_FAILURE',
          error: 'Forbidden prototype key rejected in JSON body.',
        });
        return;
      }
      continueWithActor();
      return;
    }
    let body = '';
    let size = 0;
    let responded = false;
    const fail = (status: number, payload: Record<string, unknown>) => {
      if (responded) return;
      responded = true;
      res.status(status).json(payload);
    };
    req.on('error', () => {
      fail(400, { code: 'DATA_VALIDATION_FAILURE', error: 'Request stream error.' });
    });
    req.on('data', (chunk: Buffer) => {
      if (responded) return;
      size += chunk.length;
      if (size > 256_000) {
        fail(413, { code: 'DATA_VALIDATION_FAILURE', error: 'Payload too large (max 256 KB).' });
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (responded) return;
      if (!body.trim()) {
        req.body = {};
        continueWithActor();
        return;
      }
      try {
        req.body = parseSafeJson(body);
        continueWithActor();
      } catch (err) {
        if (err instanceof ValdevraDatabaseError) {
          fail(400, { code: err.code, error: err.message });
          return;
        }
        fail(400, { code: 'DATA_VALIDATION_FAILURE', error: 'Invalid JSON request body.' });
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
        actor: currentActor(),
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
      actor: currentActor(),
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
      actor: currentActor(),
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
        actor: currentActor(),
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
      actor: currentActor(),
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
        actor: currentActor(),
        action: 'connection.created',
        targetType: 'connection',
        targetId: connId,
        status: 'ok',
        detail: `Created ${environment} ${role} connection "${name}" (${providerId}).`,
      });
      res.status(201).json({
        connection: toPublicConnection(candidate),
        warnings: validation.warnings,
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
      const nextName =
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 80)
          : conn.name;
      const nextReadOnly = typeof body.readOnly === 'boolean' ? body.readOnly : conn.readOnly;
      let nextRole = conn.role;
      if (body.role !== undefined) {
        if (typeof body.role !== 'string' || !VALID_ROLES.has(body.role)) {
          throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'Invalid connection role.');
        }
        nextRole = body.role as DatabaseConnectionRole;
      }
      let nextEnv = conn.environment;
      if (body.environment !== undefined) {
        if (typeof body.environment !== 'string' || !VALID_ENVS.has(body.environment)) {
          throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'Invalid database environment.');
        }
        nextEnv = body.environment as DatabaseEnvironmentName;
      }

      if (conn.isPrimary && nextReadOnly) {
        throw new ValdevraDatabaseError(
          'READ_ONLY_VIOLATION',
          'Cannot switch the active primary connection to read-only mode. Promote another healthy writable connection first.'
        );
      }
      if (conn.isPrimary && nextRole === 'read-replica') {
        throw new ValdevraDatabaseError(
          'CONFLICT',
          'Cannot assign the read-replica role to the active primary connection. Promote another primary first.'
        );
      }

      const optionsProvided = body.options !== undefined;
      const nextOptions = optionsProvided
        ? { ...conn.options, ...sanitizeNonSecretOptions(body.options) }
        : { ...conn.options };
      const secretRefProvided = body.secretRef !== undefined;
      const nextSecretRef = secretRefProvided ? sanitizeSecretRef(body.secretRef) : conn.secretRef;

      const optionsChanged =
        optionsProvided && JSON.stringify(nextOptions) !== JSON.stringify(conn.options);
      const secretRefChanged = secretRefProvided && nextSecretRef !== conn.secretRef;
      const envChanged = nextEnv !== conn.environment;

      let validationWarnings: string[] = [];
      if (optionsChanged || secretRefChanged || envChanged) {
        const provider = providers.get(conn.providerId);
        if (provider) {
          const candidate: ProjectDatabaseConnectionRecord = {
            ...conn,
            name: nextName,
            readOnly: nextReadOnly,
            role: nextRole,
            environment: nextEnv,
            options: nextOptions,
            secretRef: nextSecretRef,
          };
          const validation = await provider.validateConfiguration(toConnectionConfig(candidate));
          if (!validation.valid) {
            throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', validation.errors.join(' '), {
              providerId: conn.providerId,
            });
          }
          validationWarnings = validation.warnings;
        }
      }

      conn.name = nextName;
      conn.readOnly = nextReadOnly;
      conn.role = nextRole;
      conn.environment = nextEnv;
      conn.options = nextOptions;
      conn.secretRef = nextSecretRef;
      if (optionsChanged || secretRefChanged) {
        conn.health = emptyHealth();
        conn.lastTestedAt = undefined;
        state.breakers.set(conn.id, new DatabaseCircuitBreaker(5, 30_000));
        conn.circuitState = 'closed';
      }
      conn.updatedAt = new Date().toISOString();

      pushAudit(state, {
        actor: currentActor(),
        action: 'connection.updated',
        targetType: 'connection',
        targetId: conn.id,
        status: 'ok',
        detail:
          optionsChanged || secretRefChanged
            ? `Updated connection "${conn.name}". Health status reset; re-test required.`
            : `Updated connection "${conn.name}".`,
      });
      res.json({
        connection: toPublicConnection(conn),
        warnings: validationWarnings,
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
    const lockKey = `${project.id}:${connId}`;
    if (state.activeMigrationLocks.has(lockKey)) {
      res.status(409).json({
        code: 'CONFLICT',
        error: `Cannot remove connection "${conn.name}" while a migration lock is active.`,
      });
      return;
    }
    const wasPrimary = conn.isPrimary;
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
      actor: currentActor(),
      action: wasPrimary ? 'connection.primary_deleted' : 'connection.deleted',
      targetType: 'connection',
      targetId: connId,
      status: 'ok',
      detail: wasPrimary
        ? `Removed active primary connection "${conn.name}" from project registry (external database untouched). Assign a new primary connection.`
        : `Removed connection "${conn.name}" from project registry (external database untouched).`,
    });
    res.json(buildOverview(project));
  });

  app.post(`${base}/connections/:connId/rotate-secret`, parseJson, async (req: Request, res: Response) => {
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
      let validationWarnings: string[] = [];
      const provider = providers.get(conn.providerId);
      if (provider) {
        const validation = await provider.validateConfiguration(
          toConnectionConfig({ ...conn, secretRef: nextRef })
        );
        if (!validation.valid) {
          throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', validation.errors.join(' '), {
            providerId: conn.providerId,
          });
        }
        validationWarnings = validation.warnings;
      }
      conn.secretRef = nextRef;
      conn.updatedAt = new Date().toISOString();
      conn.health = emptyHealth();
      conn.lastTestedAt = undefined;
      state.breakers.set(conn.id, new DatabaseCircuitBreaker(5, 30_000));
      conn.circuitState = 'closed';
      pushAudit(state, {
        actor: currentActor(),
        action: 'connection.secret_rotated',
        targetType: 'connection',
        targetId: conn.id,
        status: 'ok',
        detail: `Rotated secret reference for "${conn.name}" to ${nextRef}. Re-test required.`,
      });
      res.json({
        connection: toPublicConnection(conn),
        warnings: validationWarnings,
        overview: buildOverview(project),
      });
    } catch (err) {
      sendError(res, err, conn.providerId);
    }
  });

  const getOrCreateBreaker = (
    state: InternalProjectDbState,
    connId: string
  ): DatabaseCircuitBreaker => {
    const existing = state.breakers.get(connId);
    if (existing) return existing;
    const created = new DatabaseCircuitBreaker(5, 30_000);
    state.breakers.set(connId, created);
    return created;
  };

  const assertProviderEnabled = (
    state: InternalProjectDbState,
    conn: ProjectDatabaseConnectionRecord
  ): DatabaseProvider => {
    const installed = state.installedProviders.get(conn.providerId);
    if (!installed || !installed.installed || !installed.enabled) {
      throw new ValdevraDatabaseError(
        'PROVIDER_UNAVAILABLE',
        `Provider "${conn.providerId}" is disabled in this project. Enable it in Providers before running operations.`,
        { providerId: conn.providerId, retryable: false }
      );
    }
    const provider = providers.get(conn.providerId);
    if (!provider) {
      throw new ValdevraDatabaseError('PROVIDER_UNAVAILABLE', 'Provider driver unavailable.', {
        providerId: conn.providerId,
        retryable: false,
      });
    }
    return provider;
  };

  const assertBreakerAllows = (
    state: InternalProjectDbState,
    conn: ProjectDatabaseConnectionRecord
  ): DatabaseCircuitBreaker => {
    const breaker = getOrCreateBreaker(state, conn.id);
    if (!breaker.canAttempt()) {
      conn.circuitState = breaker.getState().state;
      throw new ValdevraDatabaseError(
        'PROVIDER_UNAVAILABLE',
        `Circuit breaker is open for "${conn.name}" due to repeated recent failures. Wait for cooldown or reset the circuit in Connections.`,
        { providerId: conn.providerId, retryable: true }
      );
    }
    return breaker;
  };

  const isInfraFailure = (err: ValdevraDatabaseError): boolean =>
    err.code !== 'READ_ONLY_VIOLATION' &&
    err.code !== 'DATA_VALIDATION_FAILURE' &&
    err.code !== 'UNSUPPORTED_CAPABILITY' &&
    err.code !== 'PERMISSION_DENIED';

  const runConnectionHealthCheck = async (
    state: InternalProjectDbState,
    conn: ProjectDatabaseConnectionRecord
  ): Promise<DatabaseHealth> => {
    const installed = state.installedProviders.get(conn.providerId);
    if (!installed || !installed.installed || !installed.enabled) {
      const health: DatabaseHealth = {
        status: 'disconnected',
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: `Provider "${conn.providerId}" is disabled in this project.`,
      };
      conn.health = health;
      conn.lastTestedAt = health.checkedAt;
      return health;
    }
    const provider = providers.get(conn.providerId);
    if (!provider) {
      const health: DatabaseHealth = {
        status: 'unhealthy',
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: 'Provider driver unavailable.',
      };
      conn.health = health;
      conn.lastTestedAt = health.checkedAt;
      return health;
    }
    const breaker = getOrCreateBreaker(state, conn.id);
    state.metrics.healthChecksRun += 1;

    let handle = null;
    try {
      const resolvedSecret = resolveEnvSecret(conn.secretRef);
      handle = await provider.createConnection(
        toConnectionConfig(conn),
        resolvedSecret
      );
      const rawHealth = await provider.healthCheck(handle);
      const missingSecretNote =
        conn.secretRef && !resolvedSecret
          ? ` (Warning: env var "${conn.secretRef}" is not set on this server.)`
          : '';
      const health: DatabaseHealth = missingSecretNote
        ? { ...rawHealth, message: `${rawHealth.message ?? ''}${missingSecretNote}`.trim() }
        : rawHealth;
      conn.health = health;
      conn.lastTestedAt = health.checkedAt;
      if (health.status === 'healthy') {
        breaker.recordSuccess();
      } else {
        breaker.recordFailure();
      }
      conn.circuitState = breaker.getState().state;
      pushAudit(state, {
        actor: currentActor(),
        action: 'connection.tested',
        targetType: 'connection',
        targetId: conn.id,
        status: health.status === 'healthy' ? 'ok' : 'error',
        detail: `Health check for "${conn.name}": ${health.status}${health.message ? ` — ${health.message}` : ''}`,
      });
      return health;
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
        actor: currentActor(),
        action: 'connection.tested',
        targetType: 'connection',
        targetId: conn.id,
        status: 'error',
        detail: `Health check failed for "${conn.name}": ${normalized.message}`,
      });
      return health;
    } finally {
      if (handle) {
        await provider.disconnect(handle).catch(() => undefined);
      }
    }
  };

  app.post(`${base}/connections/test-all`, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const results: Array<{ connectionId: string; name: string; health: DatabaseHealth }> = [];
    for (const conn of state.connections.values()) {
      const health = await runConnectionHealthCheck(state, conn);
      results.push({ connectionId: conn.id, name: conn.name, health });
    }
    res.json({ results, overview: buildOverview(project) });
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
    try {
      assertProviderEnabled(state, conn);
    } catch (err) {
      sendError(res, err, conn.providerId);
      return;
    }
    const health = await runConnectionHealthCheck(state, conn);
    res.json({ health, overview: buildOverview(project) });
  });

  app.post(`${base}/connections/:connId/reset-circuit`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const conn = state.connections.get(String(req.params.connId));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const breaker = state.breakers.get(conn.id) ?? new DatabaseCircuitBreaker(5, 30_000);
    breaker.recordSuccess();
    state.breakers.set(conn.id, breaker);
    conn.circuitState = 'closed';
    conn.updatedAt = new Date().toISOString();
    pushAudit(state, {
      actor: currentActor(),
      action: 'connection.circuit_reset',
      targetType: 'connection',
      targetId: conn.id,
      status: 'ok',
      detail: `Reset circuit breaker for "${conn.name}" to closed.`,
    });
    res.json({ connection: toPublicConnection(conn), overview: buildOverview(project) });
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
    try {
      assertProviderEnabled(state, conn);
    } catch (err) {
      pushAudit(state, {
        actor: currentActor(),
        action: 'connection.set_primary.blocked',
        targetType: 'connection',
        targetId: conn.id,
        status: 'blocked',
        detail: `Blocked promoting "${conn.name}" to primary: provider "${conn.providerId}" is disabled.`,
      });
      sendError(res, err, conn.providerId);
      return;
    }
    if (conn.health.status !== 'healthy') {
      pushAudit(state, {
        actor: currentActor(),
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
      actor: currentActor(),
      action: 'connection.set_primary',
      targetType: 'connection',
      targetId: conn.id,
      status: 'ok',
      detail: `Promoted "${conn.name}" to primary database for project "${project.name}".`,
    });
    res.json(buildOverview(project));
  });

  app.put(`${base}/settings`, parseJson, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    try {
      const body = req.body as Record<string, unknown>;
      const next = {
        backupRetentionDays: parseBoundedInt(
          body.backupRetentionDays,
          state.settings.backupRetentionDays,
          1,
          3650,
          'backupRetentionDays'
        ),
        rpoTargetMinutes: parseBoundedInt(
          body.rpoTargetMinutes,
          state.settings.rpoTargetMinutes,
          1,
          10080,
          'rpoTargetMinutes'
        ),
        rtoTargetMinutes: parseBoundedInt(
          body.rtoTargetMinutes,
          state.settings.rtoTargetMinutes,
          1,
          10080,
          'rtoTargetMinutes'
        ),
        maxQueryRows: parseBoundedInt(
          body.maxQueryRows,
          state.settings.maxQueryRows,
          1,
          1000,
          'maxQueryRows'
        ),
        queryTimeoutMs: parseBoundedInt(
          body.queryTimeoutMs,
          state.settings.queryTimeoutMs,
          500,
          60000,
          'queryTimeoutMs'
        ),
      };
      state.settings = next;
      pushAudit(state, {
        actor: currentActor(),
        action: 'settings.updated',
        targetType: 'settings',
        targetId: project.id,
        status: 'ok',
        detail: `Updated settings (retention ${next.backupRetentionDays}d, RPO ${next.rpoTargetMinutes}m, RTO ${next.rtoTargetMinutes}m, maxRows ${next.maxQueryRows}, timeout ${next.queryTimeoutMs}ms).`,
      });
      res.json(buildOverview(project));
    } catch (err) {
      sendError(res, err);
    }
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
      const canonicalByModule = new Map(
        DEFAULT_MODULE_ROUTING_RULES.map((rule) => [rule.moduleId, rule])
      );
      const updatedByModule = new Map<string, ModuleRoutingRule>();
      for (const item of incoming) {
        if (!item || typeof item !== 'object') continue;
        const r = item as ModuleRoutingRule;
        const modId = String(r.moduleId ?? '').trim();
        if (!VALID_MODULE_IDS.has(modId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Unknown moduleId "${modId}" in routing rules.`
          );
        }
        if (updatedByModule.has(modId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Duplicate routing rule for module "${modId}".`
          );
        }
        const connId = r.connectionId ? String(r.connectionId) : null;
        if (connId && !state.connections.has(connId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Routing rule for "${modId}" references unknown connection "${connId}".`
          );
        }
        const replicaId = r.readReplicaConnectionId ? String(r.readReplicaConnectionId) : null;
        if (replicaId && !state.connections.has(replicaId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Read-replica rule for "${modId}" references unknown connection "${replicaId}".`
          );
        }
        const canonical = canonicalByModule.get(modId as ModuleRoutingRule['moduleId'])!;
        updatedByModule.set(modId, {
          moduleId: canonical.moduleId,
          label: canonical.label,
          connectionId: connId,
          readReplicaConnectionId: replicaId,
          fallbackPolicy: r.fallbackPolicy === 'fail-closed' ? 'fail-closed' : 'use-primary',
          requiredCapabilities: [...canonical.requiredCapabilities],
        });
      }
      const existingByModule = new Map(state.routingRules.map((rule) => [rule.moduleId, rule]));
      state.routingRules = DEFAULT_MODULE_ROUTING_RULES.map((canonical) => {
        const updated = updatedByModule.get(canonical.moduleId);
        if (updated) return updated;
        const existing = existingByModule.get(canonical.moduleId);
        return existing
          ? {
              ...existing,
              label: canonical.label,
              requiredCapabilities: [...canonical.requiredCapabilities],
            }
          : { ...canonical, requiredCapabilities: [...canonical.requiredCapabilities] };
      });
      const routingWarnings: string[] = [];
      for (const rule of state.routingRules) {
        if (rule.connectionId) {
          const targetConn = state.connections.get(rule.connectionId);
          if (targetConn) {
            const targetManifest = getManifest(targetConn.providerId);
            if (targetManifest) {
              for (const cap of rule.requiredCapabilities) {
                if (!targetManifest.capabilities[cap]) {
                  routingWarnings.push(
                    `Module "${rule.moduleId}" requires "${cap}", which "${targetManifest.name}" does not support.`
                  );
                }
              }
            }
            if (targetConn.readOnly && rule.moduleId !== 'analytics') {
              routingWarnings.push(
                `Module "${rule.moduleId}" points to read-only connection "${targetConn.name}"; write operations will be blocked.`
              );
            }
          }
        }
      }
      pushAudit(state, {
        actor: currentActor(),
        action: 'routing.updated',
        targetType: 'routing',
        targetId: project.id,
        status: 'ok',
        detail: `Updated ${updatedByModule.size} deterministic module routing rule(s)${routingWarnings.length > 0 ? ` (${routingWarnings.length} warning(s))` : ''}.`,
      });
      res.json({
        ...buildOverview(project),
        warnings: routingWarnings,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get(`${base}/routing/resolve`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const moduleId = typeof req.query.moduleId === 'string' ? req.query.moduleId.trim() : '';
    const operationRaw = typeof req.query.operation === 'string' ? req.query.operation.trim() : 'read';
    if (!VALID_MODULE_IDS.has(moduleId)) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: `Unknown moduleId "${moduleId}".`,
      });
      return;
    }
    if (operationRaw !== 'read' && operationRaw !== 'write') {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: 'operation query parameter must be "read" or "write".',
      });
      return;
    }
    try {
      const manifests = new Map(getAllManifests().map((m) => [m.id, m]));
      const result = resolveModuleConnection({
        moduleId: moduleId as ModuleRoutingRule['moduleId'],
        operation: operationRaw,
        rules: state.routingRules,
        connections: Array.from(state.connections.values()),
        manifests,
      });
      assertProviderEnabled(state, result.connection);
      res.json({
        moduleId,
        operation: operationRaw,
        resolvedVia: result.resolvedVia,
        connection: toPublicConnection(result.connection),
      });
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
    try {
      const seenModules = new Set<string>();
      const now = new Date().toISOString();
      const updatedByModule = new Map<string, DataOwnershipRecord>();
      for (const item of incoming) {
        if (!item || typeof item !== 'object') continue;
        const own = item as DataOwnershipRecord;
        const modId = String(own.moduleId ?? '').trim();
        if (!VALID_MODULE_IDS.has(modId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Unknown moduleId "${modId}" in ownership registry.`
          );
        }
        if (seenModules.has(modId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Duplicate ownership record for module "${modId}".`
          );
        }
        seenModules.add(modId);
        const ownerConnId = own.primaryOwnerConnectionId ? String(own.primaryOwnerConnectionId) : null;
        if (ownerConnId && !state.connections.has(ownerConnId)) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Ownership record for "${modId}" references unknown connection "${ownerConnId}".`
          );
        }
        const sourceOfTruth: DataOwnershipRecord['sourceOfTruth'] =
          own.sourceOfTruth === 'project-database' || own.sourceOfTruth === 'cache-ephemeral'
            ? own.sourceOfTruth
            : 'unassigned';
        if (sourceOfTruth === 'project-database' && !ownerConnId) {
          throw new ValdevraDatabaseError(
            'DATA_VALIDATION_FAILURE',
            `Ownership record for "${modId}" cannot use sourceOfTruth "project-database" without a primaryOwnerConnectionId.`
          );
        }
        updatedByModule.set(modId, {
          moduleId: modId as DataOwnershipRecord['moduleId'],
          entityGroup: String(own.entityGroup ?? '').slice(0, 160),
          primaryOwnerConnectionId: ownerConnId,
          sourceOfTruth,
          notes: String(own.notes ?? '').slice(0, 240),
          updatedAt: now,
        });
      }
      const existingByModule = new Map(state.ownership.map((own) => [own.moduleId, own]));
      const defaults = createDefaultDataOwnership(now);
      state.ownership = defaults.map(
        (def) => updatedByModule.get(def.moduleId) ?? existingByModule.get(def.moduleId) ?? def
      );
      pushAudit(state, {
        actor: currentActor(),
        action: 'ownership.updated',
        targetType: 'ownership',
        targetId: project.id,
        status: 'ok',
        detail: `Updated data ownership registry (${updatedByModule.size} entries).`,
      });
      res.json(buildOverview(project));
    } catch (err) {
      sendError(res, err);
    }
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
    let provider: DatabaseProvider;
    let breaker: DatabaseCircuitBreaker;
    try {
      provider = assertProviderEnabled(state, conn);
      breaker = assertBreakerAllows(state, conn);
    } catch (err) {
      sendError(res, err, conn.providerId);
      return;
    }
    if (!provider.inspectSchema) {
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
      breaker.recordSuccess();
      conn.circuitState = breaker.getState().state;
      res.json(schema);
    } catch (err) {
      const normalized = normalizeDatabaseError(err, conn.providerId);
      if (isInfraFailure(normalized)) {
        breaker.recordFailure();
        conn.circuitState = breaker.getState().state;
      }
      pushAudit(state, {
        actor: currentActor(),
        action: 'connection.explore_failed',
        targetType: 'connection',
        targetId: conn.id,
        status: normalized.code === 'PERMISSION_DENIED' ? 'blocked' : 'error',
        detail: `Schema inspection failed on "${conn.name}": ${normalized.message}`,
      });
      sendError(res, normalized, conn.providerId);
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
    let provider: DatabaseProvider;
    let breaker: DatabaseCircuitBreaker;
    try {
      provider = assertProviderEnabled(state, conn);
      breaker = assertBreakerAllows(state, conn);
    } catch (err) {
      sendError(res, err, conn.providerId);
      return;
    }
    if (!provider.executeQuery) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support query execution.`,
      });
      return;
    }
    const body = req.body as { query?: unknown; params?: unknown; maxRows?: unknown; cursor?: unknown };
    const query = typeof body.query === 'string' ? body.query : '';
    if (!query.trim()) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: 'Query text is required.',
      });
      return;
    }
    const params = Array.isArray(body.params) ? body.params : [];
    if (params.length > 100) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: 'Query params array cannot exceed 100 items.',
      });
      return;
    }
    const cursor = typeof body.cursor === 'string' && body.cursor.trim() ? body.cursor.trim() : undefined;
    const rawMaxRows = body.maxRows !== undefined ? Number(body.maxRows) : state.settings.maxQueryRows;
    const maxRows = Math.max(
      1,
      Math.min(
        state.settings.maxQueryRows,
        Number.isFinite(rawMaxRows) && rawMaxRows > 0 ? Math.floor(rawMaxRows) : state.settings.maxQueryRows
      )
    );

    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const result = await provider.executeQuery(handle, query, params, {
        timeoutMs: state.settings.queryTimeoutMs,
        maxRows,
        readOnly: conn.readOnly,
        cursor,
      });
      breaker.recordSuccess();
      conn.circuitState = breaker.getState().state;
      state.metrics.recordedQueries += 1;
      state.metrics.totalQueryLatencyMs += result.durationMs;
      state.metrics.lastQueryAt = new Date().toISOString();
      pushAudit(state, {
        actor: currentActor(),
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
      if (isInfraFailure(normalized)) {
        breaker.recordFailure();
        conn.circuitState = breaker.getState().state;
      }
      pushAudit(state, {
        actor: currentActor(),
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
    const versionClean = typeof step?.version === 'string' ? step.version.trim().slice(0, 64) : '';
    const nameClean = typeof step?.name === 'string' ? step.name.trim().slice(0, 120) : '';
    const upClean = typeof step?.upStatement === 'string' ? step.upStatement.trim() : '';
    if (!step || !versionClean || !nameClean || !upClean) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: 'Migration step requires non-empty version, name, and upStatement.',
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
    let provider: DatabaseProvider;
    let breaker: DatabaseCircuitBreaker;
    try {
      provider = assertProviderEnabled(state, conn);
      breaker = assertBreakerAllows(state, conn);
    } catch (err) {
      sendError(res, err, conn.providerId);
      return;
    }
    if (!provider.applyMigration) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support migrations.`,
      });
      return;
    }

    const dryRun = Boolean(body.dryRun);
    const checksum = step.checksum || crypto.createHash('sha256').update(upClean).digest('hex').slice(0, 16);
    if (!dryRun) {
      const alreadyApplied = state.migrations.find(
        (m) => m.connectionId === conn.id && m.version === versionClean && m.status === 'applied'
      );
      if (alreadyApplied) {
        const driftNote =
          alreadyApplied.checksum && alreadyApplied.checksum !== checksum
            ? ` Checksum drift detected (applied: ${alreadyApplied.checksum}, incoming: ${checksum}).`
            : '';
        pushAudit(state, {
          actor: currentActor(),
          action: 'migration.duplicate.blocked',
          targetType: 'migration',
          targetId: alreadyApplied.id,
          status: 'blocked',
          detail: `Blocked duplicate live apply of migration "${versionClean}" on "${conn.name}".${driftNote}`,
        });
        res.status(409).json({
          code: 'CONFLICT',
          error: `Migration version "${versionClean}" has already been applied to "${conn.name}". Use a new version or dry-run.${driftNote}`,
        });
        return;
      }
    }
    state.activeMigrationLocks.add(lockKey);
    const recId = `mig-${crypto.randomUUID().slice(0, 8)}`;
    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const outcome = await provider.applyMigration(handle, { ...step, checksum }, { dryRun });
      breaker.recordSuccess();
      conn.circuitState = breaker.getState().state;
      const record: DatabaseMigrationRecord = {
        id: recId,
        version: versionClean,
        name: nameClean,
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
      if (state.migrations.length > 200) {
        state.migrations.length = 200;
      }
      pushAudit(state, {
        actor: currentActor(),
        action: dryRun ? 'migration.dry_run' : outcome.applied ? 'migration.applied' : 'migration.descriptor_recorded',
        targetType: 'migration',
        targetId: recId,
        status: 'ok',
        detail: outcome.note ?? `Migration ${record.version} processed on "${conn.name}".`,
      });
      res.json({ record, applied: outcome.applied, note: outcome.note, overview: buildOverview(project) });
    } catch (err) {
      const normalized = normalizeDatabaseError(err, conn.providerId);
      if (isInfraFailure(normalized)) {
        breaker.recordFailure();
        conn.circuitState = breaker.getState().state;
      }
      const record: DatabaseMigrationRecord = {
        id: recId,
        version: versionClean,
        name: nameClean,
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
      if (state.migrations.length > 200) {
        state.migrations.length = 200;
      }
      pushAudit(state, {
        actor: currentActor(),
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
      scope?: unknown;
    };
    const conn = state.connections.get(String(body.connectionId ?? ''));
    if (!conn) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Connection not found.' });
      return;
    }
    const scopeRaw = body.scope !== undefined ? String(body.scope).trim() : 'schema';
    if (!VALID_BACKUP_SCOPES.has(scopeRaw)) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: 'Backup scope must be one of: full, schema, content, collections.',
      });
      return;
    }
    const scope = scopeRaw as DatabaseBackupRecord['scope'];
    let provider: DatabaseProvider;
    let breaker: DatabaseCircuitBreaker;
    try {
      provider = assertProviderEnabled(state, conn);
      breaker = assertBreakerAllows(state, conn);
    } catch (err) {
      sendError(res, err, conn.providerId);
      return;
    }
    if (!provider.createBackup) {
      res.status(400).json({
        code: 'UNSUPPORTED_CAPABILITY',
        error: `Provider "${conn.providerId}" does not support backups.`,
      });
      return;
    }
    const label = String(body.label ?? `${project.slug}-${conn.environment}`).trim().slice(0, 100);
    const backupId = `bkp-${crypto.randomUUID().slice(0, 8)}`;
    let handle = null;
    try {
      handle = await provider.createConnection(toConnectionConfig(conn), resolveEnvSecret(conn.secretRef));
      const snap = await provider.createBackup(handle, { label, scope });
      breaker.recordSuccess();
      conn.circuitState = breaker.getState().state;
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
        note: snap.note,
      };
      state.backups.unshift(backup);
      if (state.backups.length > 200) {
        state.backups.length = 200;
      }
      pushAudit(state, {
        actor: currentActor(),
        action: 'backup.created',
        targetType: 'backup',
        targetId: backupId,
        status: 'ok',
        detail: `Captured verified backup "${label}" (${scope}, sha256:${snap.integrityHash?.slice(0, 12) ?? 'none'}).`,
      });
      res.status(201).json({ backup, overview: buildOverview(project) });
    } catch (err) {
      const normalized = normalizeDatabaseError(err, conn.providerId);
      if (isInfraFailure(normalized)) {
        breaker.recordFailure();
        conn.circuitState = breaker.getState().state;
      }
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
      if (state.backups.length > 200) {
        state.backups.length = 200;
      }
      pushAudit(state, {
        actor: currentActor(),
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
    try {
      assertProviderEnabled(state, target);
    } catch (err) {
      pushAudit(state, {
        actor: currentActor(),
        action: 'backup.restore.blocked',
        targetType: 'backup',
        targetId: backup.id,
        status: 'blocked',
        detail: `Blocked restore onto "${target.name}": provider "${target.providerId}" is disabled.`,
      });
      sendError(res, err, target.providerId);
      return;
    }
    if (target.readOnly) {
      pushAudit(state, {
        actor: currentActor(),
        action: 'backup.restore.blocked',
        targetType: 'backup',
        targetId: backup.id,
        status: 'blocked',
        detail: `Blocked restore onto read-only connection "${target.name}".`,
      });
      res.status(403).json({
        code: 'READ_ONLY_VIOLATION',
        error: `Cannot restore backup "${backup.label}" onto read-only connection "${target.name}".`,
      });
      return;
    }
    if (backup.providerId !== target.providerId) {
      pushAudit(state, {
        actor: currentActor(),
        action: 'backup.restore.blocked',
        targetType: 'backup',
        targetId: backup.id,
        status: 'blocked',
        detail: `Blocked cross-provider restore from "${backup.providerId}" backup "${backup.label}" onto "${target.providerId}" connection "${target.name}".`,
      });
      res.status(409).json({
        code: 'CONFLICT',
        error: `Cannot restore a "${backup.providerId}" backup directly onto a "${target.providerId}" connection. Use Portability analysis for cross-engine migrations.`,
      });
      return;
    }
    if (target.environment === 'production') {
      const expectedToken = `CONFIRM_RESTORE:${project.id}`;
      if (String(body.confirmProductionOverwrite ?? '') !== expectedToken) {
        pushAudit(state, {
          actor: currentActor(),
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
      actor: currentActor(),
      action: 'backup.restore.validated',
      targetType: 'backup',
      targetId: backup.id,
      status: 'ok',
      detail: `Restore plan validated from backup "${backup.label}" to "${target.name}". Execute destructive restore via provider CLI/snapshot tooling.`,
    });
    res.json({
      restored: false,
      preflightVerified: true,
      executionMode: 'preflight-only',
      message: `Restore preflight verified for "${backup.label}" onto "${target.name}". No database records were overwritten; execute destructive restore via provider CLI or managed snapshot tooling.`,
      overview: buildOverview(project),
    });
  });

  app.delete(`${base}/backups/:backupId`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const backupId = String(req.params.backupId);
    const idx = state.backups.findIndex((b) => b.id === backupId);
    if (idx === -1) {
      res.status(404).json({ code: 'DATA_VALIDATION_FAILURE', error: 'Backup record not found.' });
      return;
    }
    const [removed] = state.backups.splice(idx, 1);
    pushAudit(state, {
      actor: currentActor(),
      action: 'backup.deleted',
      targetType: 'backup',
      targetId: backupId,
      status: 'ok',
      detail: `Removed backup metadata record "${removed.label}" (${removed.scope}) from catalog. External database data untouched.`,
    });
    res.json(buildOverview(project));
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
      actor: currentActor(),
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
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const targetFilter = typeof req.query.targetType === 'string' ? req.query.targetType.trim() : '';
    const auditLog = state.auditLog.filter((entry) => {
      if (statusFilter && entry.status !== statusFilter) return false;
      if (targetFilter && entry.targetType !== targetFilter) return false;
      return true;
    });
    res.json({ auditLog });
  });

  const buildCmsRepository = async (
    projectId: string,
    conn: ProjectDatabaseConnectionRecord,
    poolsToClose: Array<{ end: () => Promise<void> }>
  ): Promise<ProjectCmsRepository> => {
    if (options.createCmsRepository) {
      return options.createCmsRepository(projectId, conn);
    }
    if (conn.providerId === 'valdevra-db-firestore') {
      return new FirestoreCmsRepository({
        projectId,
        gcpProjectId: String(conn.options.gcpProjectId ?? '').trim(),
        databaseId: String(conn.options.databaseId ?? '(default)').trim(),
        useEmulator: Boolean(conn.options.useEmulator),
        emulatorHost: String(conn.options.emulatorHost ?? '').trim() || undefined,
        accessToken: resolveEnvSecret(conn.secretRef),
        readOnly: conn.readOnly,
      });
    }
    if (conn.providerId === 'valdevra-db-postgres') {
      const pgModule = await import('pg');
      const secret = resolveEnvSecret(conn.secretRef);
      const sslMode = String(conn.options.sslMode ?? 'require');
      const ssl =
        sslMode === 'disable'
          ? false
          : { rejectUnauthorized: sslMode === 'verify-full' || sslMode === 'require' };
      const pool =
        secret && /^postgres(ql)?:\/\//i.test(secret.trim())
          ? new pgModule.Pool({
              connectionString: secret.trim(),
              ssl,
              max: 4,
              connectionTimeoutMillis: 5_000,
              application_name: 'valdevracms-cms-repo',
            })
          : new pgModule.Pool({
              host: String(conn.options.host ?? '').trim(),
              port: Number(conn.options.port ?? 5432) || 5432,
              database: String(conn.options.database ?? '').trim(),
              user: String(conn.options.user ?? '').trim(),
              password: secret,
              ssl,
              max: 4,
              connectionTimeoutMillis: 5_000,
              application_name: 'valdevracms-cms-repo',
            });
      poolsToClose.push(pool);
      return new PostgresCmsRepository({
        projectId,
        executor: {
          query: (text, values) => pool.query(text, values),
        },
        readOnly: conn.readOnly,
      });
    }
    throw new ValdevraDatabaseError(
      'UNSUPPORTED_CAPABILITY',
      `CMS repository adapter is not available for provider "${conn.providerId}".`
    );
  };

  app.get(`${base}/cms/status`, (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const manifests = new Map(getAllManifests().map((m) => [m.id, m]));
    const modules = inspectProjectCmsRouting({
      rules: state.routingRules,
      connections: Array.from(state.connections.values()),
      manifests,
      readModes: state.cmsReadModes,
    });
    const snapshot = options.getProjectCmsSnapshot?.(project.id) ?? null;
    res.json({
      projectId: project.id,
      studioPersistenceIndependent: true,
      sourceCounts: snapshot
        ? {
            content: snapshot.content.length,
            settings: snapshot.settings ? 1 : 0,
            members: snapshot.members.length,
            media: snapshot.media.length,
          }
        : null,
      modules,
    });
  });

  app.put(`${base}/cms/read-mode`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const body = req.body as { moduleId?: unknown; readMode?: unknown; confirmCutover?: unknown };
    const moduleId = String(body.moduleId ?? '') as CmsRepositoryModuleId;
    const readMode = String(body.readMode ?? '') as CmsReadMode;

    if (!CMS_REPOSITORY_MODULE_IDS.includes(moduleId)) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: `Unsupported CMS module "${moduleId}". Allowed: ${CMS_REPOSITORY_MODULE_IDS.join(', ')}.`,
      });
      return;
    }
    if (!CMS_READ_MODES.includes(readMode)) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: `Unsupported read mode "${readMode}". Allowed: ${CMS_READ_MODES.join(', ')}.`,
      });
      return;
    }
    if (readMode === 'database' && body.confirmCutover !== true) {
      res.status(400).json({
        code: 'CONFIRMATION_REQUIRED',
        error: 'Pass confirmCutover: true to cut over live reads to the routed database.',
      });
      return;
    }

    const manifests = new Map(getAllManifests().map((m) => [m.id, m]));
    const poolsToClose: Array<{ end: () => Promise<void> }> = [];
    try {
      if (readMode === 'dual-read' || readMode === 'database') {
        try {
          resolveModuleConnection({
            moduleId,
            operation: 'read',
            rules: state.routingRules,
            connections: Array.from(state.connections.values()),
            manifests,
          });
        } catch (err) {
          res.status(409).json({
            code: 'CONFLICT',
            error: err instanceof Error ? err.message : 'No read-capable database connection is routed for this module.',
          });
          return;
        }
        if (readMode === 'database') {
          const snapshot: ProjectCmsSnapshot =
            options.getProjectCmsSnapshot?.(project.id) ?? {
              projectId: project.id,
              content: [],
              settings: null,
              members: [],
              media: [],
            };
          await readProjectCmsModule({
            moduleId,
            configuredMode: 'database',
            snapshot,
            rules: state.routingRules,
            connections: Array.from(state.connections.values()),
            manifests,
            createRepository: (conn) => buildCmsRepository(project.id, conn, poolsToClose),
          });
        }
      }

      const previousMode = state.cmsReadModes[moduleId] ?? 'studio-store';
      state.cmsReadModes[moduleId] = readMode;
      persistState();
      pushAudit(state, {
        actor: currentActor(),
        action: 'cms.read_mode.updated',
        targetType: 'routing',
        targetId: moduleId,
        status: 'ok',
        detail: `Changed CMS read mode for ${moduleId} from ${previousMode} to ${readMode}.`,
      });
      res.json({
        projectId: project.id,
        moduleId,
        previousMode,
        readMode,
      });
    } catch (err) {
      res.status(409).json({
        code: 'CONFLICT',
        error: err instanceof Error ? err.message : 'Failed to verify routed database read path before cutover.',
      });
    } finally {
      for (const pool of poolsToClose) {
        await pool.end().catch(() => undefined);
      }
    }
  });

  app.get(`${base}/cms/records/:moduleId`, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const moduleId = String(req.params.moduleId ?? '') as CmsRepositoryModuleId;
    if (!CMS_REPOSITORY_MODULE_IDS.includes(moduleId)) {
      res.status(400).json({
        code: 'DATA_VALIDATION_FAILURE',
        error: `Unsupported CMS module "${moduleId}". Allowed: ${CMS_REPOSITORY_MODULE_IDS.join(', ')}.`,
      });
      return;
    }
    const configuredMode: CmsReadMode = state.cmsReadModes[moduleId] ?? 'studio-store';
    const snapshot: ProjectCmsSnapshot =
      options.getProjectCmsSnapshot?.(project.id) ?? {
        projectId: project.id,
        content: [],
        settings: null,
        members: [],
        media: [],
      };
    const manifests = new Map(getAllManifests().map((m) => [m.id, m]));
    const poolsToClose: Array<{ end: () => Promise<void> }> = [];
    try {
      const result = await readProjectCmsModule({
        moduleId,
        configuredMode,
        snapshot,
        rules: state.routingRules,
        connections: Array.from(state.connections.values()),
        manifests,
        createRepository: (conn) => buildCmsRepository(project.id, conn, poolsToClose),
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    } finally {
      for (const pool of poolsToClose) {
        await pool.end().catch(() => undefined);
      }
    }
  });

  app.post(`${base}/cms/sync`, parseJson, async (req: Request, res: Response) => {
    const project = resolveProject(req, res);
    if (!project) return;
    const state = ensureProjectState(project.id);
    const body = req.body as { mode?: unknown; confirmApply?: unknown };
    const mode = body.mode === 'apply' ? 'apply' : 'dry-run';
    if (mode === 'apply' && body.confirmApply !== true) {
      res.status(400).json({
        code: 'CONFIRMATION_REQUIRED',
        error: 'Pass confirmApply: true to execute a live CMS repository sync. Run dry-run first to inspect changes.',
      });
      return;
    }
    const snapshot: ProjectCmsSnapshot =
      options.getProjectCmsSnapshot?.(project.id) ?? {
        projectId: project.id,
        content: [],
        settings: null,
        members: [],
        media: [],
      };
    const manifests = new Map(getAllManifests().map((m) => [m.id, m]));
    const poolsToClose: Array<{ end: () => Promise<void> }> = [];

    try {
      const report = await runProjectCmsSync({
        mode,
        snapshot,
        rules: state.routingRules,
        connections: Array.from(state.connections.values()),
        manifests,
        createRepository: (conn) => buildCmsRepository(project.id, conn, poolsToClose),
      });
      pushAudit(state, {
        actor: currentActor(),
        action: mode === 'apply' ? 'cms.sync.applied' : 'cms.sync.dry_run',
        targetType: 'routing',
        targetId: project.id,
        status: report.overallStatus === 'partial' ? 'error' : report.overallStatus === 'blocked' ? 'blocked' : 'ok',
        detail: `CMS repository ${mode} completed (${report.overallStatus}, dualReadVerified=${String(report.dualReadVerified)}).`,
      });
      res.json(report);
    } catch (err) {
      sendError(res, err);
    } finally {
      for (const pool of poolsToClose) {
        await pool.end().catch(() => undefined);
      }
    }
  });

  const purgeProjectData = (projectId: string): boolean => {
    const cleanId = projectId.trim();
    if (!cleanId) return false;
    const deleted = projectStates.delete(cleanId);
    if (deleted) {
      persistState();
    }
    return deleted;
  };

  return {
    base,
    providers,
    getProjectOverview: buildOverview,
    purgeProjectData,
  };
}
