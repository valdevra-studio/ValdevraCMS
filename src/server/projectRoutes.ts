import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import {
  DEFAULT_PRIMARY_DOMAIN,
  DEFAULT_ROOT_PROJECT_ID,
  PROJECT_ROLE_PERMISSIONS,
  canArchiveProject,
  canDeleteProject,
  createProjectAuditEvent,
  createProjectRecord,
  defaultBlueprintRegistry,
  ensureDefaultRootProject,
  hasProjectPermission,
  normalizeHostname,
  normalizePath,
  reassignRootProject,
  resolveProjectRequest,
  type CreateProjectInput,
  type DnsProviderId,
  type HostingProviderId,
  type ProjectDomainStrategy,
  type ProjectIsolationStrategy,
  type ProjectPermission,
  type ProjectRoleId,
  type ValdevraProject,
  type ValdevraProjectApiKey,
  type ValdevraProjectAuditEvent,
  type ValdevraProjectDnsRecord,
  type ValdevraProjectMember,
} from '../../packages/cms/projects/src/index.ts';
import type { StudioAuthService } from './studioAuth.ts';
import type { ProjectCmsSnapshot } from './cmsRepositories/types.ts';
import { probeDomainTls, type TlsProbeResult } from './tlsProbe.ts';
import {
  getDnsAdapterStatus,
  getDnsAdapterStatuses,
  pushCloudflareDnsRecord,
  pushDigitalOceanDnsRecord,
} from './dnsAdapters.ts';
import { getActiveRuntimeEnvService, type RuntimeEnvConfigService } from './runtimeEnvConfig.ts';
import {
  decryptVaultSecret,
  encryptVaultSecret,
  isConfigVaultMasterKeyConfigured,
  type EncryptedVaultEnvelope,
} from './configVaultCrypto.ts';

interface IsolatedContentEntry {
  id: string;
  projectId: string;
  typeId: string;
  title: string;
  slug: string;
  status: 'draft' | 'published';
  excerpt?: string;
  updatedAt: string;
}

interface StoredProjectMeta {
  activeThemeId: string;
  installedThemes?: string[];
  enabledPlugins: string[];
  installedPlugins?: string[];
  pluginSettings?: Record<string, Record<string, unknown>>;
  themeCustomizers?: Record<string, Record<string, unknown>>;
  siteTitle: string;
  tagline: string;
}

interface StoredApiKeyRecord extends ValdevraProjectApiKey {
  /** SHA-256 hex digest of the bearer token — plaintext tokens are never persisted. */
  tokenHash: string;
}

export type ServerBackupScope = 'full' | 'content' | 'config';

export interface StoredProjectBackup {
  id: string;
  projectId: string;
  label: string;
  scope: ServerBackupScope;
  sizeBytes: number;
  sha256: string;
  entryCount: number;
  memberCount: number;
  dnsRecordCount: number;
  createdBy: string;
  createdAt: string;
  snapshotJson: string;
}

export interface ProjectBackupPolicy {
  retentionCount: number;
  updatedAt: string;
  updatedBy: string;
}

interface PersistedStudioState {
  version: 1;
  primaryRootDomain: string;
  rootProjectId: string;
  projects: ValdevraProject[];
  auditLog: ValdevraProjectAuditEvent[];
  projectContent: Record<string, IsolatedContentEntry[]>;
  projectMeta: Record<string, StoredProjectMeta>;
  projectMembers: ValdevraProjectMember[];
  projectDnsRecords: Record<string, ValdevraProjectDnsRecord[]>;
  projectApiKeys: Record<string, StoredApiKeyRecord[]>;
  projectBackups?: Record<string, StoredProjectBackup[]>;
  projectBackupPolicies?: Record<string, ProjectBackupPolicy>;
  /** projectId -> envName -> key -> AES-256-GCM envelope bound with project+env+key AAD. */
  projectSecrets?: Record<string, Record<string, Record<string, EncryptedVaultEnvelope>>>;
}

export interface StudioProjectStoreOptions {
  primaryRootDomain?: string;
  /** File path for atomic JSON persistence. Pass `null` to disable disk persistence in isolated tests. */
  persistencePath?: string | null;
  /** Override DNS TXT lookup for automated testing. */
  resolveTxtFn?: (hostname: string) => Promise<string[][]>;
  /** Override TLS certificate probe for automated testing. */
  probeTlsFn?: (hostname: string) => Promise<TlsProbeResult>;
  /** Override fetch for Cloudflare DNS API sync tests. */
  dnsFetchFn?: typeof fetch;
  /** Verified server-side session authentication service. When provided, Bearer auth is strictly enforced. */
  authService?: StudioAuthService;
  /** Optional runtime environment config service for Studio/Project dashboard settings. */
  envConfigService?: RuntimeEnvConfigService;
  /** Allow x-valdevra-actor/role headers only when no authService is wired (legacy unit tests). */
  allowLegacyHeaderActor?: boolean;
  getKernel?: () => {
    getSnapshot?: () => {
      entries?: Array<{
        id: string;
        typeId: string;
        title: string;
        slug: string;
        status: string;
        fields?: Record<string, unknown>;
        updatedAt?: string;
      }>;
      activeThemeId?: string;
      enabledPlugins?: string[];
      siteSettings?: { siteTitle?: string; tagline?: string };
    };
  } | null;
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
  };
}

const VALID_STRATEGIES = new Set<ProjectDomainStrategy>(['root', 'subdomain', 'path', 'custom']);
const VALID_ISOLATION = new Set<ProjectIsolationStrategy>([
  'shared-db-tenant',
  'separate-schema',
  'dedicated-db',
  'dedicated-infra',
]);
const VALID_HOSTING = new Set<HostingProviderId>(['valdevra-cloud', 'vps', 'container', 'edge']);
const VALID_DNS = new Set<DnsProviderId>(['manual', 'cloudflare', 'route53', 'digitalocean']);
const VALID_ROLES = new Set<ProjectRoleId>(['owner', 'admin', 'developer', 'editor', 'contributor', 'viewer']);
const VALID_BACKUP_SCOPES = new Set<ServerBackupScope>(['full', 'content', 'config']);
const DEFAULT_RETENTION_COUNT = 10;
const MIN_RETENTION_COUNT = 1;
const MAX_RETENTION_COUNT = 100;
const SAFE_PROJECT_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const DEFAULT_PERSISTENCE_PATH = path.resolve(process.cwd(), '.valdevra-data', 'studio-projects.json');
const SUPERADMIN_ACTOR_ID = 'user-superadmin';

const READ_ONLY_PROJECT_PERMISSIONS = new Set<ProjectPermission>([
  'projects:read',
  'projects:content:read',
  'projects:media:read',
  'projects:settings:read',
  'projects:domains:read',
  'projects:users:read',
]);

function buildInitialProjectMeta(
  project: ValdevraProject,
  overrides?: {
    themeId?: string;
    pluginIds?: string[];
    siteTitle?: string;
    tagline?: string;
  }
): StoredProjectMeta {
  const bp =
    defaultBlueprintRegistry.get(project.blueprintId) ??
    defaultBlueprintRegistry.get('custom-application')!;
  const initialThemeId = overrides?.themeId || bp.recommendedThemeId || 'valdevra-core-theme';
  const initialPlugins = Array.from(
    new Set(['valdevra-core-pro', ...(bp.requiredPluginIds ?? []), ...(overrides?.pluginIds ?? [])])
  );
  return {
    activeThemeId: initialThemeId,
    installedThemes: [initialThemeId],
    enabledPlugins: initialPlugins,
    installedPlugins: [...initialPlugins],
    pluginSettings: {},
    themeCustomizers: {},
    siteTitle: overrides?.siteTitle || project.name,
    tagline: overrides?.tagline || bp.defaultSiteTagline,
  };
}

function buildDefaultProjectContent(
  project: ValdevraProject,
  nowIso: string
): IsolatedContentEntry[] {
  const bp =
    defaultBlueprintRegistry.get(project.blueprintId) ??
    defaultBlueprintRegistry.get('custom-application')!;
  return bp.defaultPages.map((pg, idx) => ({
    id: `${project.id}-page-${idx + 1}`,
    projectId: project.id,
    typeId: 'page',
    title: pg.title,
    slug: normalizePath(pg.slug),
    status: 'published',
    excerpt: pg.excerpt,
    updatedAt: nowIso,
  }));
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function safeId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return SAFE_PROJECT_ID.test(trimmed) ? trimmed : null;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeObjectKey(value: unknown, depth = 0): boolean {
  if (depth > 16 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeObjectKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) return true;
    if (hasUnsafeObjectKey((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function readLegacyHeaderActor(req: Request): { actorId: string; isSuperAdmin: boolean } {
  const headerActor = req.headers['x-valdevra-actor'];
  const actorId =
    typeof headerActor === 'string' && SAFE_PROJECT_ID.test(headerActor.trim())
      ? headerActor.trim()
      : SUPERADMIN_ACTOR_ID;
  const roleHeader = req.headers['x-valdevra-role'];
  const isSuperAdmin =
    actorId === SUPERADMIN_ACTOR_ID ||
    (typeof roleHeader === 'string' && roleHeader.trim().toLowerCase() === 'superadmin');
  return { actorId, isSuperAdmin };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function computeSha256Hex(payload: string): string {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

function stripApiKeyHash(record: StoredApiKeyRecord): ValdevraProjectApiKey {
  const { tokenHash: _unused, ...pub } = record;
  return pub;
}

function stripBackupSnapshot(record: StoredProjectBackup): Omit<StoredProjectBackup, 'snapshotJson'> {
  const { snapshotJson: _unused, ...pub } = record;
  return pub;
}

function verifyBackupIntegrity(backup: StoredProjectBackup): boolean {
  if (typeof backup.snapshotJson !== 'string' || typeof backup.sha256 !== 'string') return false;
  const actual = computeSha256Hex(backup.snapshotJson);
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(backup.sha256, 'hex');
  if (a.length !== 32 || b.length !== 32) return false;
  return crypto.timingSafeEqual(a, b);
}

function loadPersistedState(filePath: string): PersistedStudioState | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects)) return null;
    return {
      version: 1,
      primaryRootDomain: typeof parsed.primaryRootDomain === 'string' ? parsed.primaryRootDomain : DEFAULT_PRIMARY_DOMAIN,
      rootProjectId: typeof parsed.rootProjectId === 'string' ? parsed.rootProjectId : DEFAULT_ROOT_PROJECT_ID,
      projects: parsed.projects,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      projectContent: isObjectRecord(parsed.projectContent) ? (parsed.projectContent as Record<string, IsolatedContentEntry[]>) : {},
      projectMeta: isObjectRecord(parsed.projectMeta) ? (parsed.projectMeta as Record<string, StoredProjectMeta>) : {},
      projectMembers: Array.isArray(parsed.projectMembers) ? parsed.projectMembers : [],
      projectDnsRecords: isObjectRecord(parsed.projectDnsRecords) ? (parsed.projectDnsRecords as Record<string, ValdevraProjectDnsRecord[]>) : {},
      projectApiKeys: isObjectRecord(parsed.projectApiKeys) ? (parsed.projectApiKeys as Record<string, StoredApiKeyRecord[]>) : {},
      projectBackups: isObjectRecord(parsed.projectBackups) ? (parsed.projectBackups as Record<string, StoredProjectBackup[]>) : {},
      projectBackupPolicies: isObjectRecord(parsed.projectBackupPolicies) ? (parsed.projectBackupPolicies as Record<string, ProjectBackupPolicy>) : {},
      projectSecrets: isObjectRecord(parsed.projectSecrets)
        ? (parsed.projectSecrets as Record<string, Record<string, Record<string, EncryptedVaultEnvelope>>>)
        : {},
    };
  } catch {
    return null;
  }
}

function writePersistedState(filePath: string, state: PersistedStudioState): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
}

export function mountStudioProjectRoutes(app: Express, options: StudioProjectStoreOptions = {}) {
  const getPrimaryRootDomain = (): string => {
    const envSvc = options.envConfigService ?? getActiveRuntimeEnvService();
    return (
      normalizeHostname(
        options.primaryRootDomain ||
          process.env.VALDEVRA_ROOT_DOMAIN ||
          envSvc?.getEffectiveStudioVar('VALDEVRA_ROOT_DOMAIN')
      ) || DEFAULT_PRIMARY_DOMAIN
    );
  };
  const initialRootDomain = getPrimaryRootDomain();

  const persistencePath =
    options.persistencePath === null
      ? null
      : options.persistencePath || DEFAULT_PERSISTENCE_PATH;

  const resolveTxt = options.resolveTxtFn ?? ((hostname: string) => dns.resolveTxt(hostname));
  const probeTls = options.probeTlsFn ?? ((hostname: string) => probeDomainTls(hostname));

  const loaded = persistencePath ? loadPersistedState(persistencePath) : null;

  const ensured = ensureDefaultRootProject({
    projects: loaded?.projects ?? [],
    rootProjectId: loaded?.rootProjectId,
    primaryRootDomain: initialRootDomain,
    ownerId: SUPERADMIN_ACTOR_ID,
  });

  let projects: ValdevraProject[] = ensured.projects;
  let rootProjectId: string = ensured.rootProjectId;
  let auditLog: ValdevraProjectAuditEvent[] = [
    ...ensured.auditEvents,
    ...(loaded?.auditLog ?? []),
  ].slice(0, 300);

  const projectContentMap = new Map<string, IsolatedContentEntry[]>(
    Object.entries(loaded?.projectContent ?? {})
  );
  const projectMetaMap = new Map<string, StoredProjectMeta>(
    Object.entries(loaded?.projectMeta ?? {})
  );
  let projectMembers: ValdevraProjectMember[] = [...(loaded?.projectMembers ?? [])];
  const projectDnsMap = new Map<string, ValdevraProjectDnsRecord[]>(
    Object.entries(loaded?.projectDnsRecords ?? {})
  );
  const projectApiKeyMap = new Map<string, StoredApiKeyRecord[]>(
    Object.entries(loaded?.projectApiKeys ?? {})
  );
  const projectBackupMap = new Map<string, StoredProjectBackup[]>(
    Object.entries(loaded?.projectBackups ?? {})
  );
  const projectBackupPolicyMap = new Map<string, ProjectBackupPolicy>(
    Object.entries(loaded?.projectBackupPolicies ?? {})
  );
  const projectSecretsMap = new Map<string, Record<string, Record<string, EncryptedVaultEnvelope>>>(
    Object.entries(loaded?.projectSecrets ?? {})
  );
  const projectDeletedHooks: Array<(projectId: string) => void> = [];

  const getBackupPolicy = (projectId: string): ProjectBackupPolicy => {
    return (
      projectBackupPolicyMap.get(projectId) ?? {
        retentionCount: DEFAULT_RETENTION_COUNT,
        updatedAt: new Date(0).toISOString(),
        updatedBy: 'system',
      }
    );
  };

  const applyRetentionPolicy = (projectId: string, retentionCount: number): number => {
    const existing = projectBackupMap.get(projectId) ?? [];
    if (existing.length <= retentionCount) return 0;
    const prunedCount = existing.length - retentionCount;
    projectBackupMap.set(projectId, existing.slice(0, retentionCount));
    return prunedCount;
  };

  // Ensure Root Project always has owner membership
  if (!projectMembers.some((m) => m.projectId === rootProjectId && m.userId === SUPERADMIN_ACTOR_ID)) {
    projectMembers.push({
      id: `pmem-${rootProjectId}-owner`,
      projectId: rootProjectId,
      userId: SUPERADMIN_ACTOR_ID,
      roleId: 'owner',
      addedAt: new Date().toISOString(),
    });
  }

  // Migrate initial root-level content only when not already hydrated; initialize
  // theme/plugin metadata through the exact same blueprint initializer as every other project
  // so Default Root Project never inherits mutable global kernel theme/plugin state.
  if (!projectContentMap.has(rootProjectId)) {
    const rootProject = projects.find((p) => p.id === rootProjectId);
    const kernelSnap = options.getKernel?.()?.getSnapshot?.();
    const initialEntries: IsolatedContentEntry[] = (kernelSnap?.entries ?? []).map((e) => ({
      id: e.id,
      projectId: rootProjectId,
      typeId: e.typeId || 'page',
      title: e.title || 'Untitled',
      slug: normalizePath(e.slug),
      status: e.status === 'published' ? 'published' : 'draft',
      excerpt: typeof e.fields?.excerpt === 'string' ? e.fields.excerpt : undefined,
      updatedAt: e.updatedAt || new Date().toISOString(),
    }));
    projectContentMap.set(rootProjectId, initialEntries);
    if (!projectMetaMap.has(rootProjectId) && rootProject) {
      projectMetaMap.set(
        rootProjectId,
        buildInitialProjectMeta(rootProject, {
          siteTitle: kernelSnap?.siteSettings?.siteTitle || rootProject.name,
          tagline: kernelSnap?.siteSettings?.tagline || undefined,
        })
      );
    }
    if (initialEntries.length > 0) {
      auditLog.unshift(
        createProjectAuditEvent({
          action: 'root-content-migrated',
          projectId: rootProjectId,
          actorId: 'system',
          summary: `Migrated ${initialEntries.length} root-level content entries into Default Project.`,
        })
      );
    }
  } else if (!projectMetaMap.has(rootProjectId)) {
    const rootProject = projects.find((p) => p.id === rootProjectId);
    if (rootProject) {
      projectMetaMap.set(rootProjectId, buildInitialProjectMeta(rootProject));
    }
  }

  const persistNow = () => {
    if (!persistencePath) return;
    try {
      writePersistedState(persistencePath, {
        version: 1,
        primaryRootDomain: getPrimaryRootDomain(),
        rootProjectId,
        projects,
        auditLog,
        projectContent: Object.fromEntries(projectContentMap.entries()),
        projectMeta: Object.fromEntries(projectMetaMap.entries()),
        projectMembers,
        projectDnsRecords: Object.fromEntries(projectDnsMap.entries()),
        projectApiKeys: Object.fromEntries(projectApiKeyMap.entries()),
        projectBackups: Object.fromEntries(projectBackupMap.entries()),
        projectBackupPolicies: Object.fromEntries(projectBackupPolicyMap.entries()),
        projectSecrets: Object.fromEntries(projectSecretsMap.entries()),
      });
    } catch (err) {
      options.logger?.warn('Failed to persist Studio projects state', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // Persist initial hydration if newly created
  if (ensured.created) {
    persistNow();
  }

  const pushAudit = (ev: ValdevraProjectAuditEvent) => {
    auditLog = [ev, ...auditLog].slice(0, 300);
  };

  const requireAuthenticatedActor = (
    req: Request,
    res: Response
  ): { actorId: string; isSuperAdmin: boolean } | null => {
    if (options.authService) {
      const actor = options.authService.resolveRequestActor(req);
      if (!actor) {
        res.status(401).json({
          code: 'AUTH_REQUIRED',
          error: 'Studio authentication required. Sign in to continue.',
        });
        return null;
      }
      return { actorId: actor.id, isSuperAdmin: actor.isSuperAdmin };
    }
    if (options.allowLegacyHeaderActor === false) {
      res.status(401).json({
        code: 'AUTH_REQUIRED',
        error: 'Studio authentication service is required.',
      });
      return null;
    }
    return readLegacyHeaderActor(req);
  };

  const authorizeProject = (
    req: Request,
    res: Response,
    projectId: string,
    permission: ProjectPermission,
    authOptions?: { allowInactive?: boolean }
  ): { ok: true; actorId: string } | { ok: false } => {
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return { ok: false };
    const { actorId, isSuperAdmin } = authActor;
    const allowed = hasProjectPermission({
      projectId,
      userId: actorId,
      isPlatformSuperAdmin: isSuperAdmin,
      permission,
      members: projectMembers,
    });
    if (!allowed) {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: `Actor "${actorId}" lacks required permission "${permission}" on project "${projectId}".`,
      });
      return { ok: false };
    }
    if (!authOptions?.allowInactive && !READ_ONLY_PROJECT_PERMISSIONS.has(permission)) {
      const targetProject = projects.find((p) => p.id === projectId);
      if (targetProject && (targetProject.status === 'paused' || targetProject.status === 'archived')) {
        const isArchived = targetProject.status === 'archived';
        res.status(isArchived ? 409 : 403).json({
          code: isArchived ? 'PROJECT_ARCHIVED' : 'PROJECT_PAUSED',
          error: `Project "${projectId}" is ${targetProject.status}. Mutating operations are blocked until the project is reactivated.`,
        });
        return { ok: false };
      }
    }
    return { ok: true, actorId };
  };

  const createProjectFromInput = (input: CreateProjectInput) => {
    const result = createProjectRecord(input, projects, getPrimaryRootDomain());
    if (!result.ok) {
      return { ok: false as const, error: result.error };
    }
    const now = new Date().toISOString();
    projects = [...projects, result.project];
    projectMembers = [...projectMembers, ...result.members];
    projectContentMap.set(result.project.id, buildDefaultProjectContent(result.project, now));
    projectMetaMap.set(
      result.project.id,
      buildInitialProjectMeta(result.project, {
        themeId: input.themeId,
        pluginIds: input.pluginIds,
      })
    );
    pushAudit(result.auditEvent);
    persistNow();
    options.logger?.info('Created Studio project', {
      projectId: result.project.id,
      slug: result.project.slug,
      ownerId: result.project.ownerId,
      isAccountDefault: Boolean(result.project.isAccountDefault),
    });
    return result;
  };

  const provisionAccountDefaultProject = (
    ownerId: string,
    opts?: { blueprintId?: string; name?: string }
  ):
    | { ok: true; created: boolean; project: ValdevraProject; members: ValdevraProjectMember[]; auditEvent?: ValdevraProjectAuditEvent }
    | { ok: false; error: string } => {
    if (!SAFE_PROJECT_ID.test(ownerId)) {
      return { ok: false, error: 'Invalid account owner identifier.' };
    }
    const existing = projects.find((p) => p.ownerId === ownerId && p.isAccountDefault === true);
    if (existing) {
      return {
        ok: true,
        created: false,
        project: existing,
        members: projectMembers.filter((m) => m.projectId === existing.id),
      };
    }
    const ownerDigest = crypto.createHash('sha256').update(ownerId, 'utf8').digest('hex').slice(0, 8);
    let slug = `acct-${ownerDigest}-default`;
    if (projects.some((p) => p.slug === slug || p.id === `project-${slug}`)) {
      slug = `acct-${ownerDigest}-${crypto.randomBytes(3).toString('hex')}-default`;
    }
    const created = createProjectFromInput({
      name: sanitizeText(opts?.name, 120) || 'Default Project',
      slug,
      description: 'Independent account-owned Default Project provisioned through the standard project pipeline.',
      ownerId,
      isAccountDefault: true,
      blueprintId: sanitizeText(opts?.blueprintId, 80) || 'custom-application',
      domainStrategy: 'path',
    });
    if (!created.ok) {
      return created;
    }
    return {
      ok: true,
      created: true,
      project: created.project,
      members: created.members,
      auditEvent: created.auditEvent,
    };
  };

  const jsonBody = express.json({ limit: '2mb' });

  const listProjectsHandler = (req: Request, res: Response) => {
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    const { actorId, isSuperAdmin: superAdmin } = authActor;
    const visibleProjects = superAdmin
      ? projects
      : projects.filter((p) =>
          projectMembers.some((m) => m.projectId === p.id && m.userId === actorId)
        );
    res.json({
      primaryRootDomain: getPrimaryRootDomain(),
      rootProjectId,
      persistenceMode: persistencePath ? 'disk-json' : 'memory',
      projects: visibleProjects.map((p) => {
        const meta = projectMetaMap.get(p.id);
        const content = projectContentMap.get(p.id) ?? [];
        const memberCount = projectMembers.filter((m) => m.projectId === p.id).length;
        return {
          ...p,
          activeThemeId: meta?.activeThemeId ?? 'valdevra-core-theme',
          enabledPluginCount: meta?.enabledPlugins.length ?? 0,
          entryCount: content.length,
          memberCount,
        };
      }),
    });
  };

  const getProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:read').ok) return;
    const meta = projectMetaMap.get(id);
    const content = projectContentMap.get(id) ?? [];
    res.json({
      project,
      rootProjectId,
      runtime: meta ?? null,
      entryCount: content.length,
      members: projectMembers.filter((m) => m.projectId === id),
      dnsRecords: projectDnsMap.get(id) ?? [],
      apiKeys: (projectApiKeyMap.get(id) ?? []).map(stripApiKeyHash),
    });
  };

  const createProjectHandler = (req: Request, res: Response) => {
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    const name = sanitizeText(req.body.name, 120);
    const slug = sanitizeText(req.body.slug, 80);
    const blueprintId = sanitizeText(req.body.blueprintId, 80) || 'custom-application';
    const rawStrategy = sanitizeText(req.body.domainStrategy, 24) as ProjectDomainStrategy;
    const rawIsolation = sanitizeText(req.body.isolationStrategy, 32) as ProjectIsolationStrategy;
    const rawHosting = sanitizeText(req.body.hostingProvider, 32) as HostingProviderId;
    const rawDns = sanitizeText(req.body.dnsProvider, 32) as DnsProviderId;

    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    if (!authActor.isSuperAdmin) {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Only Studio superadmins can create new projects.',
      });
      return;
    }
    const actorId = authActor.actorId;
    let ownerId = actorId;
    if (req.body.ownerId !== undefined && req.body.ownerId !== null && req.body.ownerId !== '') {
      const candidateOwner = safeId(req.body.ownerId);
      if (!candidateOwner) {
        res.status(400).json({ code: 'INVALID_OWNER_ID', error: 'Invalid ownerId identifier.' });
        return;
      }
      if (
        options.authService &&
        candidateOwner !== SUPERADMIN_ACTOR_ID &&
        !options.authService.listMemberAccounts().some((acc) => acc.userId === candidateOwner)
      ) {
        res.status(404).json({ code: 'OWNER_NOT_FOUND', error: `Account "${candidateOwner}" does not exist.` });
        return;
      }
      ownerId = candidateOwner;
    }
    const input: CreateProjectInput = {
      name,
      slug,
      description: sanitizeText(req.body.description, 500) || undefined,
      icon: sanitizeText(req.body.icon, 40) || undefined,
      category: sanitizeText(req.body.category, 60) || undefined,
      ownerId,
      blueprintId,
      themeId: sanitizeText(req.body.themeId, 80) || undefined,
      pluginIds: Array.isArray(req.body.pluginIds)
        ? req.body.pluginIds.filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(0, 40)
        : undefined,
      domainStrategy: VALID_STRATEGIES.has(rawStrategy) ? rawStrategy : 'path',
      hostname: sanitizeText(req.body.hostname, 253) || undefined,
      isolationStrategy: VALID_ISOLATION.has(rawIsolation) ? rawIsolation : undefined,
      hostingProvider: VALID_HOSTING.has(rawHosting) ? rawHosting : 'valdevra-cloud',
      dnsProvider: VALID_DNS.has(rawDns) ? rawDns : 'manual',
    };

    const result = createProjectFromInput(input);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ project: result.project, members: result.members, auditEvent: result.auditEvent });
  };

  const getMyDefaultProjectHandler = (req: Request, res: Response) => {
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    const owned = projects.find((p) => p.ownerId === authActor.actorId && p.isAccountDefault === true);
    if (!owned) {
      res.status(404).json({
        code: 'NO_DEFAULT_PROJECT',
        error: 'No account-owned Default Project has been provisioned for this account yet.',
      });
      return;
    }
    const meta = projectMetaMap.get(owned.id);
    const content = projectContentMap.get(owned.id) ?? [];
    res.json({
      project: owned,
      runtime: meta ?? null,
      entryCount: content.length,
      members: projectMembers.filter((m) => m.projectId === owned.id),
    });
  };

  const provisionAccountDefaultProjectHandler = (req: Request, res: Response) => {
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    if (!authActor.isSuperAdmin) {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Only Studio superadmins can provision account Default Projects.',
      });
      return;
    }
    const userId = safeId(req.params.userId);
    if (!userId) {
      res.status(400).json({ code: 'INVALID_USER_ID', error: 'Invalid account userId.' });
      return;
    }
    if (
      options.authService &&
      userId !== SUPERADMIN_ACTOR_ID &&
      !options.authService.listMemberAccounts().some((acc) => acc.userId === userId)
    ) {
      res.status(404).json({ code: 'ACCOUNT_NOT_FOUND', error: `Account "${userId}" does not exist.` });
      return;
    }
    const blueprintId = isObjectRecord(req.body) ? sanitizeText(req.body.blueprintId, 80) || undefined : undefined;
    const result = provisionAccountDefaultProject(userId, { blueprintId });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(result.created ? 201 : 200).json({
      created: result.created,
      project: result.project,
      members: result.members,
      auditEvent: result.auditEvent,
    });
  };

  const patchProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const existing = projects.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write', { allowInactive: true });
    if (!auth.ok) return;
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (hasUnsafeObjectKey(req.body)) {
      res.status(400).json({ code: 'UNSAFE_PAYLOAD', error: 'Rejected forbidden object key in JSON payload.' });
      return;
    }

    const requestedStatus =
      req.body.status === 'active' || req.body.status === 'paused' ? req.body.status : undefined;
    if (existing.status === 'archived') {
      res.status(409).json({
        code: 'PROJECT_ARCHIVED',
        error: 'Archived projects must be restored via POST /api/studio/projects/:id/archive before editing.',
      });
      return;
    }
    if (existing.status === 'paused' && requestedStatus !== 'active') {
      res.status(403).json({
        code: 'PROJECT_PAUSED',
        error: `Project "${existing.id}" is paused. Reactivate it (status: "active") before editing settings.`,
      });
      return;
    }
    if (requestedStatus === 'paused' && (existing.id === rootProjectId || existing.isRootProject || existing.protectedRoot)) {
      res.status(409).json({
        code: 'ROOT_PROTECTED',
        error: 'Cannot pause the active Root Project. Assign another project to the root domain first.',
      });
      return;
    }

    if (
      existing.id === rootProjectId &&
      ((typeof req.body.isRootProject === 'boolean' && req.body.isRootProject === false) ||
        (typeof req.body.domainStrategy === 'string' && req.body.domainStrategy !== 'root'))
    ) {
      res.status(409).json({
        code: 'ROOT_PROTECTED',
        error:
          'Cannot remove root-domain mapping from the active Root Project directly. Use the Set as Root Project workflow on another active project first.',
      });
      return;
    }

    const patchName = sanitizeText(req.body.name, 120);
    const patchDesc = typeof req.body.description === 'string' ? sanitizeText(req.body.description, 500) : undefined;
    const patchCat = sanitizeText(req.body.category, 60);
    const patchIsolation = sanitizeText(req.body.isolationStrategy, 32) as ProjectIsolationStrategy;
    const patchHosting = sanitizeText(req.body.hostingProvider, 32) as HostingProviderId;
    const patchDns = sanitizeText(req.body.dnsProvider, 32) as DnsProviderId;

    const updated: ValdevraProject = {
      ...existing,
      name: patchName.length >= 2 ? patchName : existing.name,
      description: patchDesc !== undefined ? patchDesc : existing.description,
      category: patchCat || existing.category,
      status: requestedStatus ?? existing.status,
      isolationStrategy: VALID_ISOLATION.has(patchIsolation) ? patchIsolation : existing.isolationStrategy,
      hostingProvider: VALID_HOSTING.has(patchHosting) ? patchHosting : existing.hostingProvider,
      dnsProvider: VALID_DNS.has(patchDns) ? patchDns : existing.dnsProvider,
      favorite: typeof req.body.favorite === 'boolean' ? req.body.favorite : existing.favorite,
      updatedAt: new Date().toISOString(),
    };

    projects = projects.map((p) => (p.id === id ? updated : p));
    const ev = createProjectAuditEvent({
      action: 'project-updated',
      projectId: id,
      actorId: auth.actorId,
      summary: `Updated project "${updated.name}".`,
    });
    pushAudit(ev);
    persistNow();
    res.json({ project: updated, auditEvent: ev });
  };

  const deleteProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const target = projects.find((p) => p.id === id);
    let actorId: string;
    if (target) {
      const auth = authorizeProject(req, res, id, 'projects:delete', { allowInactive: true });
      if (!auth.ok) return;
      actorId = auth.actorId;
    } else {
      const authActor = requireAuthenticatedActor(req, res);
      if (!authActor) return;
      actorId = authActor.actorId;
    }
    const guard = canDeleteProject(target, rootProjectId, actorId);
    if (!guard.ok) {
      if (guard.auditEvent) {
        pushAudit(guard.auditEvent);
        persistNow();
      }
      const status = guard.code === 'NOT_FOUND' ? 404 : 409;
      options.logger?.warn('Blocked project deletion', { projectId: id, code: guard.code });
      res.status(status).json({
        code: guard.code,
        error: guard.error,
        auditEvent: guard.auditEvent,
      });
      return;
    }

    projects = projects.filter((p) => p.id !== id);
    projectContentMap.delete(id);
    projectMetaMap.delete(id);
    projectDnsMap.delete(id);
    projectApiKeyMap.delete(id);
    projectBackupMap.delete(id);
    projectBackupPolicyMap.delete(id);
    projectSecretsMap.delete(id);
    projectMembers = projectMembers.filter((m) => m.projectId !== id);
    const ev = createProjectAuditEvent({
      action: 'project-deleted',
      projectId: id,
      actorId,
      summary: `Deleted project "${target!.name}" (${target!.slug}).`,
    });
    pushAudit(ev);
    persistNow();
    for (const hook of projectDeletedHooks) {
      try {
        hook(id);
      } catch (err) {
        options.logger?.warn('Project deletion cleanup hook failed', {
          projectId: id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    res.json({ ok: true, deletedProjectId: id, auditEvent: ev });
  };

  const archiveProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const target = projects.find((p) => p.id === id);
    let actorId: string;
    if (target) {
      const auth = authorizeProject(req, res, id, 'projects:write', { allowInactive: true });
      if (!auth.ok) return;
      actorId = auth.actorId;
    } else {
      const authActor = requireAuthenticatedActor(req, res);
      if (!authActor) return;
      actorId = authActor.actorId;
    }
    const guard = canArchiveProject(target, rootProjectId, actorId);
    if (!guard.ok) {
      if (guard.auditEvent) {
        pushAudit(guard.auditEvent);
        persistNow();
      }
      const status = guard.code === 'NOT_FOUND' ? 404 : 409;
      res.status(status).json({
        code: guard.code,
        error: guard.error,
        auditEvent: guard.auditEvent,
      });
      return;
    }

    const nextStatus = target!.status === 'archived' ? 'active' : 'archived';
    const updated: ValdevraProject = {
      ...target!,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    projects = projects.map((p) => (p.id === id ? updated : p));
    const ev = createProjectAuditEvent({
      action: 'project-archived',
      projectId: id,
      actorId,
      summary: `${nextStatus === 'archived' ? 'Archived' : 'Restored'} project "${updated.name}".`,
    });
    pushAudit(ev);
    persistNow();
    res.json({ ok: true, project: updated, auditEvent: ev });
  };

  const setRootHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    const { actorId, isSuperAdmin: canManageRoot } = authActor;
    const targetMeta = projectMetaMap.get(id);
    const result = reassignRootProject({
      projects,
      currentRootProjectId: rootProjectId,
      targetProjectId: id,
      primaryRootDomain: getPrimaryRootDomain(),
      actorId,
      actorCanManageRoot: canManageRoot,
      targetHasValidTheme: targetMeta ? Boolean(targetMeta.activeThemeId) : true,
    });
    pushAudit(result.auditEvent);
    if (!result.ok) {
      persistNow();
      if (!canManageRoot) {
        res.status(403).json(result);
        return;
      }
      const targetExists = projects.some((p) => p.id === id);
      res.status(targetExists ? 409 : 404).json(result);
      return;
    }
    projects = result.projects;
    rootProjectId = result.newRootProjectId ?? rootProjectId;
    persistNow();
    res.json({ ...result, rootProjectId });
  };

  const verifyDomainHandler = async (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const domainId = safeId(req.params.domainId);
    if (!id || !domainId) {
      res.status(400).json({ error: 'Invalid project or domain identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:domains:manage');
    if (!auth.ok) return;
    const domain = project.domains.find((d) => d.id === domainId);
    if (!domain) {
      res.status(404).json({ error: 'Domain mapping not found.' });
      return;
    }

    const checkedAt = new Date().toISOString();
    if (domain.strategy === 'path' || domain.isRootMapping) {
      res.json({
        verified: domain.verified,
        sslStatus: domain.sslStatus,
        method: 'platform-origin',
        checkedAt,
        message: 'Path/root routing uses the primary Studio origin; no external TXT record check is required.',
      });
      return;
    }

    const lookupHost = `_valdevra-verify.${normalizeHostname(domain.hostname)}`;
    let txtValues: string[] = [];
    let lookupError: string | undefined;
    try {
      const records = await resolveTxt(lookupHost);
      txtValues = records.map((chunks) => chunks.join('').trim());
    } catch (err) {
      lookupError =
        err instanceof Error ? `DNS TXT lookup failed for ${lookupHost}: ${err.message}` : `DNS TXT lookup failed for ${lookupHost}.`;
    }

    const matched = txtValues.some((val) => val === domain.verificationToken);
    const verificationError = matched
      ? undefined
      : lookupError || `Expected TXT record "${domain.verificationToken}" at ${lookupHost}, found ${txtValues.length} record(s).`;

    projects = projects.map((p) => {
      if (p.id !== id) return p;
      return {
        ...p,
        domains: p.domains.map((d) =>
          d.id === domainId
            ? {
                ...d,
                verified: matched,
                // Honest TLS status: verifying DNS ownership does NOT provision an SSL certificate.
                sslStatus: matched ? d.sslStatus : 'pending',
                lastCheckedAt: checkedAt,
                verificationError,
              }
            : d
        ),
        updatedAt: checkedAt,
      };
    });
    pushAudit(
      createProjectAuditEvent({
        action: 'project-domain-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: matched
          ? `Verified DNS TXT ownership for "${domain.hostname}".`
          : `DNS TXT verification did not match for "${domain.hostname}".`,
        details: verificationError,
      })
    );
    persistNow();

    res.json({
      verified: matched,
      matched,
      sslStatus: matched ? domain.sslStatus : 'pending',
      method: 'dns-txt-lookup',
      lookupHost,
      expectedToken: domain.verificationToken,
      recordsChecked: txtValues.length,
      checkedAt,
      error: verificationError,
      message: matched
        ? 'Domain ownership verified via live DNS TXT record. Run Check TLS to probe the certificate on port 443.'
        : verificationError,
    });
  };

  const probeDomainTlsHandler = async (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const domainId = safeId(req.params.domainId);
    if (!id || !domainId) {
      res.status(400).json({ error: 'Invalid project or domain identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:domains:manage');
    if (!auth.ok) return;
    const domain = project.domains.find((d) => d.id === domainId);
    if (!domain) {
      res.status(404).json({ error: 'Domain mapping not found.' });
      return;
    }

    if (domain.strategy === 'path' || domain.isRootMapping) {
      res.json({
        hostname: domain.hostname,
        reachable: false,
        authorized: false,
        sslStatus: domain.sslStatus,
        checkedAt: new Date().toISOString(),
        error: 'Path/root mappings inherit TLS termination from the primary Studio origin proxy.',
      });
      return;
    }

    const result = await probeTls(domain.hostname);
    projects = projects.map((p) => {
      if (p.id !== id) return p;
      return {
        ...p,
        domains: p.domains.map((d) =>
          d.id === domainId
            ? {
                ...d,
                sslStatus: result.sslStatus,
                lastTlsCheckAt: result.checkedAt,
                tlsExpiresAt: result.validTo,
                tlsDaysRemaining: result.daysRemaining,
                tlsIssuer: result.issuer,
                tlsError: result.error,
              }
            : d
        ),
        updatedAt: result.checkedAt,
      };
    });
    pushAudit(
      createProjectAuditEvent({
        action: 'project-domain-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: result.sslStatus === 'active'
          ? `TLS probe verified certificate for "${domain.hostname}" (${result.daysRemaining ?? '?'} days remaining).`
          : `TLS probe reported "${result.sslStatus}" for "${domain.hostname}".`,
        details: result.error,
      })
    );
    persistNow();
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.blocked ? 403 : 200).json(result);
  };

  const listDnsAdaptersHandler = (req: Request, res: Response) => {
    if (!requireAuthenticatedActor(req, res)) return;
    const projectId = typeof req.query.projectId === 'string' ? safeId(req.query.projectId) ?? undefined : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ adapters: getDnsAdapterStatuses(projectId) });
  };

  const syncCloudflareDnsHandler = async (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:dns:manage');
    if (!auth.ok) return;

    const rawType = sanitizeText(req.body?.type, 10).toUpperCase();
    const validTypes = new Set(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV']);
    const name = sanitizeText(req.body?.name, 253);
    const value = sanitizeText(req.body?.value, 1024);
    if (!validTypes.has(rawType) || !name || !value) {
      res.status(400).json({ error: 'Valid DNS record type, name, and value are required.' });
      return;
    }
    const sanitizedTtl =
      typeof req.body?.ttl === 'number' && Number.isFinite(req.body.ttl)
        ? Math.max(60, Math.min(86400, Math.floor(req.body.ttl)))
        : 1;
    const result = await pushCloudflareDnsRecord({
      projectId: id,
      type: rawType as ValdevraProjectDnsRecord['type'],
      name,
      content: value,
      ttl: sanitizedTtl,
      proxied: Boolean(req.body?.proxied),
      fetchFn: options.dnsFetchFn,
    });
    if (!result.ok) {
      const status = result.code === 'ADAPTER_NOT_CONFIGURED' ? 409 : 502;
      res.status(status).json(result);
      return;
    }
    const record: ValdevraProjectDnsRecord = {
      id: `dns-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      projectId: id,
      domainId: safeId(req.body?.domainId) ?? 'default',
      type: rawType as ValdevraProjectDnsRecord['type'],
      name,
      value,
      ttl: sanitizedTtl,
      proxied: result.proxied,
      status: 'pending',
      updatedAt: new Date().toISOString(),
    };
    const existing = projectDnsMap.get(id) ?? [];
    projectDnsMap.set(id, [record, ...existing]);
    pushAudit(
      createProjectAuditEvent({
        action: 'project-domain-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Synced ${record.type} record "${record.name}" to Cloudflare (pending propagation).`,
      })
    );
    persistNow();
    res.status(201).json({ record, providerRecordId: result.recordId });
  };

  const syncDigitalOceanDnsHandler = async (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:dns:manage');
    if (!auth.ok) return;

    const rawType = sanitizeText(req.body?.type, 10).toUpperCase();
    const validTypes = new Set(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'CAA', 'SRV']);
    const name = sanitizeText(req.body?.name, 253);
    const value = sanitizeText(req.body?.value, 1024);
    const domain = sanitizeText(req.body?.domain, 253) || project.domains[0]?.hostname || '';
    if (!validTypes.has(rawType) || !name || !value || !domain) {
      res.status(400).json({ error: 'Valid domain, DNS record type, name, and value are required.' });
      return;
    }
    const sanitizedTtl =
      typeof req.body?.ttl === 'number' && Number.isFinite(req.body.ttl)
        ? Math.max(60, Math.min(86400, Math.floor(req.body.ttl)))
        : 1800;
    const result = await pushDigitalOceanDnsRecord({
      domain,
      type: rawType as ValdevraProjectDnsRecord['type'],
      name,
      content: value,
      ttl: sanitizedTtl,
      fetchFn: options.dnsFetchFn,
    });
    if (!result.ok) {
      const status = result.code === 'ADAPTER_NOT_CONFIGURED' ? 409 : 502;
      res.status(status).json(result);
      return;
    }
    const record: ValdevraProjectDnsRecord = {
      id: `dns-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      projectId: id,
      domainId: safeId(req.body?.domainId) ?? 'default',
      type: rawType as ValdevraProjectDnsRecord['type'],
      name,
      value,
      ttl: sanitizedTtl,
      proxied: false,
      status: 'pending',
      updatedAt: new Date().toISOString(),
    };
    const existing = projectDnsMap.get(id) ?? [];
    projectDnsMap.set(id, [record, ...existing]);
    pushAudit(
      createProjectAuditEvent({
        action: 'project-domain-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Synced ${record.type} record "${record.name}" to DigitalOcean (pending propagation).`,
      })
    );
    persistNow();
    res.status(201).json({ record, providerRecordId: result.recordId });
  };

  const upsertMemberHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:users:manage');
    if (!auth.ok) return;
    const userId = safeId(req.body?.userId);
    const roleId = sanitizeText(req.body?.roleId, 32) as ProjectRoleId;
    if (!userId || !VALID_ROLES.has(roleId)) {
      res.status(400).json({ error: 'Valid userId and roleId are required.' });
      return;
    }
    const existingProject = projects.find((p) => p.id === id);
    const existing = projectMembers.find((m) => m.projectId === id && m.userId === userId);
    const callerIsOwner =
      authActor.isSuperAdmin ||
      projectMembers.some((m) => m.projectId === id && m.userId === auth.actorId && m.roleId === 'owner');
    if (
      !callerIsOwner &&
      (roleId === 'owner' ||
        existing?.roleId === 'owner' ||
        userId === existingProject?.ownerId ||
        userId === SUPERADMIN_ACTOR_ID)
    ) {
      res.status(403).json({
        code: 'OWNER_REQUIRED',
        error: 'Only the project owner or a Studio superadmin can assign or modify the owner role.',
      });
      return;
    }
    const member: ValdevraProjectMember = existing
      ? { ...existing, roleId }
      : {
          id: `pmem-${id}-${userId}`,
          projectId: id,
          userId,
          roleId,
          addedAt: new Date().toISOString(),
        };
    projectMembers = [
      ...projectMembers.filter((m) => !(m.projectId === id && m.userId === userId)),
      member,
    ];
    pushAudit(
      createProjectAuditEvent({
        action: 'project-member-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Assigned role "${roleId}" to user "${userId}".`,
      })
    );
    persistNow();
    res.json({ member, permissions: PROJECT_ROLE_PERMISSIONS[roleId] });
  };

  const removeMemberHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const userId = safeId(req.params.userId);
    if (!id || !userId) {
      res.status(400).json({ error: 'Invalid project or user identifier.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:users:manage');
    if (!auth.ok) return;
    const existingProject = projects.find((p) => p.id === id);
    const existing = projectMembers.find((m) => m.projectId === id && m.userId === userId);
    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    if (
      existing.roleId === 'owner' ||
      userId === existingProject?.ownerId ||
      userId === SUPERADMIN_ACTOR_ID
    ) {
      res.status(409).json({ error: 'Cannot remove the project owner.' });
      return;
    }
    projectMembers = projectMembers.filter((m) => !(m.projectId === id && m.userId === userId));
    pushAudit(
      createProjectAuditEvent({
        action: 'project-member-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Removed user "${userId}" from project.`,
      })
    );
    persistNow();
    res.json({ ok: true, removedUserId: userId });
  };

  const createApiKeyHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:api:manage');
    if (!auth.ok) return;
    const name = sanitizeText(req.body?.name, 100) || 'Project API Token';
    const rawRandom = crypto.randomBytes(18).toString('base64url');
    const plainToken = `vld_${id.replace(/[^a-z0-9]/g, '').slice(0, 6)}_${rawRandom}`;
    const record: StoredApiKeyRecord = {
      id: `pak-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      projectId: id,
      name,
      prefix: `${plainToken.slice(0, 14)}…`,
      scopes: ['projects:read', 'projects:content:read'],
      createdAt: new Date().toISOString(),
      tokenHash: hashToken(plainToken),
    };
    const existing = projectApiKeyMap.get(id) ?? [];
    projectApiKeyMap.set(id, [record, ...existing]);
    pushAudit(
      createProjectAuditEvent({
        action: 'project-api-key-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Created project API key "${record.name}" (${record.prefix}).`,
      })
    );
    persistNow();
    res.status(201).json({ key: stripApiKeyHash(record), plainToken });
  };

  const revokeApiKeyHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const keyId = safeId(req.params.keyId);
    if (!id || !keyId) {
      res.status(400).json({ error: 'Invalid project or key identifier.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:api:manage');
    if (!auth.ok) return;
    const existing = projectApiKeyMap.get(id) ?? [];
    if (!existing.some((k) => k.id === keyId)) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    const revokedAt = new Date().toISOString();
    projectApiKeyMap.set(
      id,
      existing.map((k) => (k.id === keyId ? { ...k, revokedAt } : k))
    );
    pushAudit(
      createProjectAuditEvent({
        action: 'project-api-key-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Revoked API key "${keyId}".`,
      })
    );
    persistNow();
    res.json({ ok: true, keyId, revokedAt });
  };

  const projectHealthHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:read').ok) return;
    const content = projectContentMap.get(id) ?? [];
    const meta = projectMetaMap.get(id);
    const verifiedDomains = project.domains.filter((d) => d.verified).length;
    const pendingDomains = project.domains.length - verifiedDomains;
    const backups = projectBackupMap.get(id) ?? [];
    const policy = getBackupPolicy(id);
    const dnsStatus = getDnsAdapterStatus(project.dnsProvider, id);
    const probedDomains = project.domains.filter((d) => Boolean(d.lastTlsCheckAt));
    const activeTlsDomains = probedDomains.filter((d) => d.sslStatus === 'active').length;
    res.json({
      projectId: id,
      checkedAt: new Date().toISOString(),
      persistenceMode: persistencePath ? 'disk-json' : 'memory',
      localRuntime: {
        status: project.status === 'active' ? 'healthy' : project.status,
        entryCount: content.length,
        activeThemeId: meta?.activeThemeId ?? 'valdevra-core-theme',
        enabledPluginCount: meta?.enabledPlugins.length ?? 0,
        memberCount: projectMembers.filter((m) => m.projectId === id).length,
        verifiedDomains,
        pendingDomains,
        activeApiKeys: (projectApiKeyMap.get(id) ?? []).filter((k) => !k.revokedAt).length,
        backupCount: backups.length,
        lastBackupAt: backups[0]?.createdAt ?? null,
        backupRetentionCount: policy.retentionCount,
        tlsProbedDomains: probedDomains.length,
        tlsActiveDomains: activeTlsDomains,
      },
      externalProbes: {
        hosting: project.hostingProvider === 'valdevra-cloud' ? 'local-runtime' : 'unconfigured',
        dnsProvider: dnsStatus.mode === 'manual' ? 'manual-dns' : dnsStatus.configured ? 'api-configured' : 'unconfigured',
        sslMonitoring: probedDomains.length > 0 ? 'on-demand-probe' : 'unconfigured',
        offsiteBackups: 'unconfigured',
        note: 'On-demand server TLS probing and local disk backup retention are active. Automated external uptime probes, remote hosting runners, and offsite encrypted storage require external provider infrastructure.',
      },
    });
  };

  const listBackupsHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:read').ok) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      backups: (projectBackupMap.get(id) ?? []).map(stripBackupSnapshot),
      policy: getBackupPolicy(id),
      storageMode: persistencePath ? 'disk-json' : 'memory',
      offsiteConfigured: false,
    });
  };

  const createBackupHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:backups:manage');
    if (!auth.ok) return;

    const rawScope = sanitizeText(req.body?.scope, 24) as ServerBackupScope;
    const scope: ServerBackupScope = VALID_BACKUP_SCOPES.has(rawScope) ? rawScope : 'full';
    const label =
      sanitizeText(req.body?.label, 120) ||
      `${project.name} (${scope}) — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
    const content = projectContentMap.get(id) ?? [];
    const meta = projectMetaMap.get(id) ?? null;
    const members = projectMembers.filter((m) => m.projectId === id);
    const dnsRecords = projectDnsMap.get(id) ?? [];

    // API key hashes, plaintext tokens, and user password hashes are strictly excluded from snapshots.
    const snapshotPayload = {
      format: 'valdevra-project-backup',
      version: 1,
      projectId: id,
      scope,
      capturedAt: new Date().toISOString(),
      capturedBy: auth.actorId,
      ...(scope === 'full' || scope === 'content' ? { content } : {}),
      ...(scope === 'full' || scope === 'config'
        ? {
            meta,
            members,
            dnsRecords,
          }
        : {}),
    };
    const snapshotJson = JSON.stringify(snapshotPayload);
    const backup: StoredProjectBackup = {
      id: `pbk-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      projectId: id,
      label,
      scope,
      sizeBytes: Buffer.byteLength(snapshotJson, 'utf8'),
      sha256: computeSha256Hex(snapshotJson),
      entryCount: scope === 'full' || scope === 'content' ? content.length : 0,
      memberCount: scope === 'full' || scope === 'config' ? members.length : 0,
      dnsRecordCount: scope === 'full' || scope === 'config' ? dnsRecords.length : 0,
      createdBy: auth.actorId,
      createdAt: snapshotPayload.capturedAt,
      snapshotJson,
    };

    const existing = projectBackupMap.get(id) ?? [];
    projectBackupMap.set(id, [backup, ...existing]);
    const policy = getBackupPolicy(id);
    const prunedCount = applyRetentionPolicy(id, policy.retentionCount);
    pushAudit(
      createProjectAuditEvent({
        action: 'project-backup',
        projectId: id,
        actorId: auth.actorId,
        summary: `Created server backup "${backup.label}" (${backup.scope}, ${backup.entryCount} entries)${
          prunedCount > 0 ? `; pruned ${prunedCount} oldest snapshot(s) per retention policy` : ''
        }.`,
      })
    );
    persistNow();
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      backup: stripBackupSnapshot(backup),
      prunedCount,
      policy,
    });
  };

  const updateBackupPolicyHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:backups:manage');
    if (!auth.ok) return;

    const rawCount = Number(req.body?.retentionCount);
    if (!Number.isInteger(rawCount) || rawCount < MIN_RETENTION_COUNT || rawCount > MAX_RETENTION_COUNT) {
      res.status(400).json({
        code: 'INVALID_RETENTION',
        error: `Retention count must be a whole number between ${MIN_RETENTION_COUNT} and ${MAX_RETENTION_COUNT}.`,
      });
      return;
    }
    const policy: ProjectBackupPolicy = {
      retentionCount: rawCount,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.actorId,
    };
    projectBackupPolicyMap.set(id, policy);
    const prunedCount = applyRetentionPolicy(id, rawCount);
    pushAudit(
      createProjectAuditEvent({
        action: 'project-backup',
        projectId: id,
        actorId: auth.actorId,
        summary: `Updated backup retention policy to keep last ${rawCount} snapshot(s)${
          prunedCount > 0 ? `; pruned ${prunedCount} oldest` : ''
        }.`,
      })
    );
    persistNow();
    res.json({ policy, prunedCount });
  };

  const downloadBackupHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const backupId = safeId(req.params.backupId);
    if (!id || !backupId) {
      res.status(400).json({ error: 'Invalid project or backup identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:backups:manage', { allowInactive: true }).ok) return;

    const backup = (projectBackupMap.get(id) ?? []).find((b) => b.id === backupId);
    if (!backup) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    if (!verifyBackupIntegrity(backup)) {
      res.status(409).json({
        code: 'CHECKSUM_MISMATCH',
        error: 'Backup integrity check failed. Snapshot checksum does not match stored content.',
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="valdevra-backup-${id}-${backupId}.json"`);
    res.setHeader('X-Valdevra-Checksum-Sha256', backup.sha256);
    res.send(backup.snapshotJson);
  };

  const restoreBackupHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const backupId = safeId(req.params.backupId);
    if (!id || !backupId) {
      res.status(400).json({ error: 'Invalid project or backup identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:backups:manage');
    if (!auth.ok) return;

    if (req.body?.confirmRestore !== true) {
      res.status(400).json({
        code: 'CONFIRMATION_REQUIRED',
        error: 'Restoring a backup replaces project state and requires confirmRestore: true.',
      });
      return;
    }
    const backup = (projectBackupMap.get(id) ?? []).find((b) => b.id === backupId);
    if (!backup) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    if (!verifyBackupIntegrity(backup)) {
      res.status(409).json({
        code: 'CHECKSUM_MISMATCH',
        error: 'Restore aborted: backup SHA-256 integrity checksum mismatch.',
      });
      return;
    }

    let parsed: {
      content?: IsolatedContentEntry[];
      meta?: StoredProjectMeta | null;
      members?: ValdevraProjectMember[];
      dnsRecords?: ValdevraProjectDnsRecord[];
    };
    try {
      parsed = JSON.parse(backup.snapshotJson) as typeof parsed;
    } catch {
      res.status(409).json({ code: 'CORRUPT_SNAPSHOT', error: 'Restore aborted: snapshot JSON could not be parsed.' });
      return;
    }
    if (hasUnsafeObjectKey(parsed)) {
      res.status(409).json({ code: 'UNSAFE_SNAPSHOT', error: 'Restore aborted: snapshot contains forbidden object keys.' });
      return;
    }

    let restoredEntries = 0;
    let restoredMembers = 0;
    let restoredDns = 0;
    if ((backup.scope === 'full' || backup.scope === 'content') && Array.isArray(parsed.content)) {
      const safeEntries = parsed.content.filter((e) => e && typeof e.id === 'string' && e.projectId === id);
      projectContentMap.set(id, safeEntries);
      restoredEntries = safeEntries.length;
    }
    if (backup.scope === 'full' || backup.scope === 'config') {
      if (parsed.meta && typeof parsed.meta === 'object') {
        projectMetaMap.set(id, parsed.meta);
      }
      if (Array.isArray(parsed.members)) {
        const safeMembers = parsed.members.filter((m) => m && m.projectId === id && typeof m.userId === 'string');
        // Always guarantee Root Project keeps its superadmin owner membership.
        if (
          id === rootProjectId &&
          !safeMembers.some((m) => m.userId === SUPERADMIN_ACTOR_ID && m.roleId === 'owner')
        ) {
          safeMembers.push({
            id: `pmem-${rootProjectId}-owner`,
            projectId: rootProjectId,
            userId: SUPERADMIN_ACTOR_ID,
            roleId: 'owner',
            addedAt: new Date().toISOString(),
          });
        }
        projectMembers = [...projectMembers.filter((m) => m.projectId !== id), ...safeMembers];
        restoredMembers = safeMembers.length;
      }
      if (Array.isArray(parsed.dnsRecords)) {
        const safeDns = parsed.dnsRecords.filter((d) => d && d.projectId === id);
        projectDnsMap.set(id, safeDns);
        restoredDns = safeDns.length;
      }
    }

    pushAudit(
      createProjectAuditEvent({
        action: 'project-backup',
        projectId: id,
        actorId: auth.actorId,
        summary: `Restored server backup "${backup.label}" (${backup.scope}).`,
      })
    );
    persistNow();
    res.json({
      ok: true,
      restoredBackupId: backupId,
      scope: backup.scope,
      restoredCounts: {
        entries: restoredEntries,
        members: restoredMembers,
        dnsRecords: restoredDns,
      },
    });
  };

  const deleteBackupHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const backupId = safeId(req.params.backupId);
    if (!id || !backupId) {
      res.status(400).json({ error: 'Invalid project or backup identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:backups:manage');
    if (!auth.ok) return;
    const existing = projectBackupMap.get(id) ?? [];
    const target = existing.find((b) => b.id === backupId);
    if (!target) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    projectBackupMap.set(
      id,
      existing.filter((b) => b.id !== backupId)
    );
    pushAudit(
      createProjectAuditEvent({
        action: 'project-backup',
        projectId: id,
        actorId: auth.actorId,
        summary: `Deleted server backup "${target.label}".`,
      })
    );
    persistNow();
    res.json({ ok: true, deletedBackupId: backupId });
  };

  const listBlueprintsHandler = (_req: Request, res: Response) => {
    res.json({ blueprints: defaultBlueprintRegistry.list() });
  };

  const resolveRouteHandler = (req: Request, res: Response) => {
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '/';
    const activePrimaryDomain = getPrimaryRootDomain();
    const rawHost =
      typeof req.query.host === 'string'
        ? req.query.host
        : typeof req.headers.host === 'string'
          ? req.headers.host
          : activePrimaryDomain;
    const resolution = resolveProjectRequest({
      pathname: rawPath,
      hostname: rawHost,
      primaryRootDomain: activePrimaryDomain,
      projects,
      rootProjectId,
    });
    if (!authActor.isSuperAdmin && resolution.projectId) {
      const isMember = projectMembers.some(
        (m) => m.projectId === resolution.projectId && m.userId === authActor.actorId
      );
      if (!isMember) {
        res.json({
          primaryRootDomain: activePrimaryDomain,
          resolution: {
            matched: false,
            strategy: 'unmatched',
            statusCode: 403,
            reason: 'Project access is restricted to assigned members.',
          },
        });
        return;
      }
    }
    res.json({
      primaryRootDomain: activePrimaryDomain,
      rootProjectId: authActor.isSuperAdmin ? rootProjectId : undefined,
      resolution,
    });
  };

  const listAuditHandler = (req: Request, res: Response) => {
    const authActor = requireAuthenticatedActor(req, res);
    if (!authActor) return;
    const projectId = typeof req.query.projectId === 'string' ? safeId(req.query.projectId) : null;
    if (projectId) {
      if (!authorizeProject(req, res, projectId, 'projects:read').ok) return;
      const events = auditLog.filter((e) => e.projectId === projectId || e.targetProjectId === projectId);
      res.json({ events });
      return;
    }
    if (!authActor.isSuperAdmin) {
      const allowedIds = new Set(
        projectMembers.filter((m) => m.userId === authActor.actorId).map((m) => m.projectId)
      );
      const events = auditLog.filter(
        (e) => (e.projectId && allowedIds.has(e.projectId)) || (e.targetProjectId && allowedIds.has(e.targetProjectId))
      );
      res.json({ events });
      return;
    }
    res.json({ events: auditLog });
  };

  const getProjectContentHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:content:read').ok) return;
    res.json({
      projectId: id,
      entries: projectContentMap.get(id) ?? [],
      runtime: projectMetaMap.get(id) ?? null,
    });
  };

  const createProjectContentHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:content:write').ok) return;
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    const title = sanitizeText(req.body.title, 180);
    const slug = sanitizeText(req.body.slug, 180);
    const typeId = sanitizeText(req.body.typeId, 48) || 'page';
    if (!title || title.length < 1) {
      res.status(400).json({ error: 'Content title is required.' });
      return;
    }
    const status = req.body.status === 'draft' ? 'draft' : 'published';
    const normSlug = normalizePath(slug || `/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`);
    const entry: IsolatedContentEntry = {
      id: `${id}-entry-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      projectId: id,
      typeId,
      title,
      slug: normSlug,
      status,
      excerpt: sanitizeText(req.body.excerpt, 400) || undefined,
      updatedAt: new Date().toISOString(),
    };
    const existing = projectContentMap.get(id) ?? [];
    projectContentMap.set(id, [entry, ...existing]);
    persistNow();
    res.status(201).json({ projectId: id, entry });
  };

  const ensureProjectMeta = (projectId: string): StoredProjectMeta => {
    let meta = projectMetaMap.get(projectId);
    if (!meta) {
      const proj = projects.find((p) => p.id === projectId);
      meta = {
        activeThemeId: 'valdevra-core-theme',
        installedThemes: ['valdevra-core-theme'],
        enabledPlugins: ['valdevra-core-pro'],
        installedPlugins: ['valdevra-core-pro'],
        pluginSettings: {},
        themeCustomizers: {},
        siteTitle: proj?.name ?? projectId,
        tagline: '',
      };
      projectMetaMap.set(projectId, meta);
    }
    meta.installedPlugins = Array.from(new Set([...(meta.installedPlugins ?? []), ...meta.enabledPlugins]));
    meta.installedThemes = Array.from(new Set([...(meta.installedThemes ?? []), meta.activeThemeId]));
    meta.pluginSettings = meta.pluginSettings ?? {};
    meta.themeCustomizers = meta.themeCustomizers ?? {};
    return meta;
  };

  const VALID_ENV_NAMES = new Set(['development', 'staging', 'production']);
  const SECRET_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;
  const SECRET_LIKE_NAME = /(SECRET|PASSWORD|TOKEN|PRIVATE|CREDENTIAL|API_KEY|SIGNING_KEY)/i;

  const secretAad = (projectId: string, envName: string, key: string) =>
    `project:${projectId}:env:${envName}:secret:${key}`;

  const getProjectExtensionsHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:read').ok) return;
    const meta = ensureProjectMeta(id);
    const activeSet = new Set(meta.enabledPlugins);
    res.json({
      projectId: id,
      scope: `project:${id}`,
      activeThemeId: meta.activeThemeId,
      installedThemes: [...(meta.installedThemes ?? [])],
      installedPlugins: [...(meta.installedPlugins ?? [])],
      enabledPlugins: [...meta.enabledPlugins],
      inactivePlugins: (meta.installedPlugins ?? []).filter((pid) => !activeSet.has(pid)),
      configuredPlugins: Object.keys(meta.pluginSettings ?? {}),
    });
  };

  const installProjectPluginHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const pluginId = safeId(req.params.pluginId);
    if (!id || !pluginId) {
      res.status(400).json({ error: 'Invalid project or plugin identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:plugins:manage');
    if (!auth.ok) return;
    const meta = ensureProjectMeta(id);
    meta.installedPlugins = Array.from(new Set([...(meta.installedPlugins ?? []), pluginId]));
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Installed plugin "${pluginId}" strictly in project "${id}".`,
      })
    );
    persistNow();
    res.status(200).json({ ok: true, projectId: id, pluginId, installed: true, active: meta.enabledPlugins.includes(pluginId) });
  };

  const activateProjectPluginHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const pluginId = safeId(req.params.pluginId);
    if (!id || !pluginId) {
      res.status(400).json({ error: 'Invalid project or plugin identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:plugins:manage');
    if (!auth.ok) return;
    const meta = ensureProjectMeta(id);
    meta.installedPlugins = Array.from(new Set([...(meta.installedPlugins ?? []), pluginId]));
    meta.enabledPlugins = Array.from(new Set([...meta.enabledPlugins, pluginId]));
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Activated plugin "${pluginId}" strictly in project "${id}".`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, pluginId, installed: true, active: true });
  };

  const deactivateProjectPluginHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const pluginId = safeId(req.params.pluginId);
    if (!id || !pluginId) {
      res.status(400).json({ error: 'Invalid project or plugin identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:plugins:manage');
    if (!auth.ok) return;
    if (pluginId === 'valdevra-core-pro') {
      res.status(409).json({ code: 'CORE_PROTECTED', error: 'Core module cannot be disabled.' });
      return;
    }
    const meta = ensureProjectMeta(id);
    meta.enabledPlugins = meta.enabledPlugins.filter((pid) => pid !== pluginId);
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Deactivated plugin "${pluginId}" in project "${id}".`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, pluginId, active: false });
  };

  const uninstallProjectPluginHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const pluginId = safeId(req.params.pluginId);
    if (!id || !pluginId) {
      res.status(400).json({ error: 'Invalid project or plugin identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:plugins:manage');
    if (!auth.ok) return;
    if (pluginId === 'valdevra-core-pro') {
      res.status(409).json({ code: 'CORE_PROTECTED', error: 'Core module cannot be uninstalled.' });
      return;
    }
    const purgeData = req.query.purgeData === 'true';
    const meta = ensureProjectMeta(id);
    meta.enabledPlugins = meta.enabledPlugins.filter((pid) => pid !== pluginId);
    meta.installedPlugins = (meta.installedPlugins ?? []).filter((pid) => pid !== pluginId);
    if (purgeData && meta.pluginSettings) {
      delete meta.pluginSettings[pluginId];
    }
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Uninstalled plugin "${pluginId}" from project "${id}"${purgeData ? ' (config purged)' : ''}.`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, pluginId, installed: false, purgedData: purgeData });
  };

  const getProjectPluginConfigHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const pluginId = safeId(req.params.pluginId);
    if (!id || !pluginId) {
      res.status(400).json({ error: 'Invalid project or plugin identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:settings:read').ok) return;
    const meta = ensureProjectMeta(id);
    res.json({ projectId: id, pluginId, config: meta.pluginSettings?.[pluginId] ?? {} });
  };

  const putProjectPluginConfigHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const pluginId = safeId(req.params.pluginId);
    if (!id || !pluginId) {
      res.status(400).json({ error: 'Invalid project or plugin identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write');
    if (!auth.ok) return;
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Configuration body must be a JSON object.' });
      return;
    }
    if (hasUnsafeObjectKey(req.body)) {
      res.status(400).json({ code: 'UNSAFE_PAYLOAD', error: 'Rejected forbidden object key in plugin configuration.' });
      return;
    }
    const meta = ensureProjectMeta(id);
    const nextConfig = {
      ...(meta.pluginSettings?.[pluginId] ?? {}),
      ...req.body,
    };
    meta.pluginSettings = {
      ...(meta.pluginSettings ?? {}),
      [pluginId]: nextConfig,
    };
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Updated configuration for plugin "${pluginId}" in project "${id}".`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, pluginId, config: nextConfig });
  };

  const installProjectThemeHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const themeId = safeId(req.params.themeId);
    if (!id || !themeId) {
      res.status(400).json({ error: 'Invalid project or theme identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:themes:manage');
    if (!auth.ok) return;
    const meta = ensureProjectMeta(id);
    meta.installedThemes = Array.from(new Set([...(meta.installedThemes ?? []), themeId]));
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Installed theme "${themeId}" strictly in project "${id}".`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, themeId, installedThemes: meta.installedThemes });
  };

  const activateProjectThemeHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const themeId = safeId(req.params.themeId);
    if (!id || !themeId) {
      res.status(400).json({ error: 'Invalid project or theme identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:themes:manage');
    if (!auth.ok) return;
    const meta = ensureProjectMeta(id);
    meta.installedThemes = Array.from(new Set([...(meta.installedThemes ?? []), themeId]));
    meta.activeThemeId = themeId;
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Activated theme "${themeId}" strictly in project "${id}". Studio and other projects unchanged.`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, activeThemeId: themeId });
  };

  const getProjectThemeConfigHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const themeId = safeId(req.params.themeId);
    if (!id || !themeId) {
      res.status(400).json({ error: 'Invalid project or theme identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:settings:read').ok) return;
    const meta = ensureProjectMeta(id);
    res.json({ projectId: id, themeId, config: meta.themeCustomizers?.[themeId] ?? {} });
  };

  const putProjectThemeConfigHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const themeId = safeId(req.params.themeId);
    if (!id || !themeId) {
      res.status(400).json({ error: 'Invalid project or theme identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write');
    if (!auth.ok) return;
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Theme config body must be a JSON object.' });
      return;
    }
    if (hasUnsafeObjectKey(req.body)) {
      res.status(400).json({ code: 'UNSAFE_PAYLOAD', error: 'Rejected forbidden object key in theme configuration.' });
      return;
    }
    const meta = ensureProjectMeta(id);
    meta.themeCustomizers = {
      ...(meta.themeCustomizers ?? {}),
      [themeId]: req.body,
    };
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Updated configuration for theme "${themeId}" strictly in project "${id}".`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, themeId, config: req.body });
  };

  const uninstallProjectThemeHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const themeId = safeId(req.params.themeId);
    if (!id || !themeId) {
      res.status(400).json({ error: 'Invalid project or theme identifier.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:themes:manage');
    if (!auth.ok) return;
    const meta = ensureProjectMeta(id);
    if (meta.activeThemeId === themeId) {
      res.status(409).json({
        code: 'ACTIVE_THEME_PROTECTED',
        error: 'Cannot uninstall the active theme. Activate another theme in this project first.',
      });
      return;
    }
    meta.installedThemes = (meta.installedThemes ?? []).filter((t) => t !== themeId);
    if (meta.themeCustomizers) {
      delete meta.themeCustomizers[themeId];
    }
    pushAudit(
      createProjectAuditEvent({
        action: 'project-extension-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Uninstalled theme "${themeId}" from project "${id}". Shared catalog unchanged.`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, themeId, installed: false });
  };

  const putProjectEnvHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const envName = sanitizeText(req.params.envName, 32);
    if (!id || !VALID_ENV_NAMES.has(envName)) {
      res.status(400).json({ error: 'Invalid project identifier or environment name.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    const project = projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write');
    if (!auth.ok) return;
    if (!isObjectRecord(req.body) || typeof req.body.key !== 'string') {
      res.status(400).json({ error: 'Provide { key, value } JSON body.' });
      return;
    }
    const varKey = req.body.key.trim().toUpperCase();
    if (!SECRET_KEY_PATTERN.test(varKey)) {
      res.status(400).json({ error: 'Invalid environment variable name.' });
      return;
    }
    if (SECRET_LIKE_NAME.test(varKey)) {
      res.status(400).json({
        code: 'SECRET_IN_PUBLIC_ENV',
        error: 'Secret-like keys must be stored via the encrypted /secrets endpoint, never in public env vars.',
      });
      return;
    }
    const val = req.body.value === null ? null : sanitizeText(req.body.value, 500);
    projects = projects.map((p) => {
      if (p.id !== id) return p;
      return {
        ...p,
        environments: p.environments.map((env) => {
          if (env.name !== envName) return env;
          const nextVars = { ...env.publicVars };
          if (val === null) delete nextVars[varKey];
          else nextVars[varKey] = val;
          return { ...env, publicVars: nextVars };
        }),
        updatedAt: new Date().toISOString(),
      };
    });
    pushAudit(
      createProjectAuditEvent({
        action: 'project-env-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `${val === null ? 'Removed' : 'Updated'} public env var "${varKey}" in "${envName}".`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, envName, key: varKey });
  };

  const listProjectSecretsHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const envName = sanitizeText(req.params.envName, 32);
    if (!id || !VALID_ENV_NAMES.has(envName)) {
      res.status(400).json({ error: 'Invalid project identifier or environment name.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!authorizeProject(req, res, id, 'projects:settings:read').ok) return;
    const envSecrets = projectSecretsMap.get(id)?.[envName] ?? {};
    res.json({
      projectId: id,
      envName,
      vaultConfigured: isConfigVaultMasterKeyConfigured(),
      secrets: Object.entries(envSecrets).map(([key, env]) => ({
        key,
        alg: env.alg,
        keyVersion: env.keyVersion,
        encryptedAt: env.encryptedAt,
      })),
    });
  };

  const putProjectSecretHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const envName = sanitizeText(req.params.envName, 32);
    const secretKey = sanitizeText(req.params.key, 64).toUpperCase();
    if (!id || !VALID_ENV_NAMES.has(envName) || !SECRET_KEY_PATTERN.test(secretKey)) {
      res.status(400).json({ error: 'Invalid project ID, environment name, or secret key.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write');
    if (!auth.ok) return;
    if (!isObjectRecord(req.body) || typeof req.body.value !== 'string' || !req.body.value) {
      res.status(400).json({ error: 'Secret value must be a non-empty string.' });
      return;
    }
    if (!isConfigVaultMasterKeyConfigured()) {
      res.status(503).json({
        code: 'VAULT_KEY_UNCONFIGURED',
        error: 'VALDEVRA_CONFIG_MASTER_KEY is required on the server to encrypt project secrets.',
      });
      return;
    }
    const envelope = encryptVaultSecret(req.body.value, secretAad(id, envName, secretKey));
    const currentProjSecrets = projectSecretsMap.get(id) ?? {};
    currentProjSecrets[envName] = {
      ...(currentProjSecrets[envName] ?? {}),
      [secretKey]: envelope,
    };
    projectSecretsMap.set(id, currentProjSecrets);
    projects = projects.map((p) =>
      p.id !== id
        ? p
        : {
            ...p,
            environments: p.environments.map((env) =>
              env.name !== envName
                ? env
                : {
                    ...env,
                    secretKeys: Array.from(new Set([...(env.secretKeys ?? []), secretKey])),
                  }
            ),
            updatedAt: new Date().toISOString(),
          }
    );
    pushAudit(
      createProjectAuditEvent({
        action: 'project-secret-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Encrypted secret "${secretKey}" inside project "${id}" (${envName}). Value omitted from audit log.`,
      })
    );
    persistNow();
    res.status(200).json({
      ok: true,
      projectId: id,
      envName,
      key: secretKey,
      alg: envelope.alg,
      encryptedAt: envelope.encryptedAt,
    });
  };

  const deleteProjectSecretHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    const envName = sanitizeText(req.params.envName, 32);
    const secretKey = sanitizeText(req.params.key, 64).toUpperCase();
    if (!id || !VALID_ENV_NAMES.has(envName) || !SECRET_KEY_PATTERN.test(secretKey)) {
      res.status(400).json({ error: 'Invalid project ID, environment name, or secret key.' });
      return;
    }
    if (!requireAuthenticatedActor(req, res)) return;
    if (!projects.some((p) => p.id === id)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write');
    if (!auth.ok) return;
    const currentProjSecrets = projectSecretsMap.get(id);
    if (currentProjSecrets?.[envName]) {
      delete currentProjSecrets[envName][secretKey];
    }
    projects = projects.map((p) =>
      p.id !== id
        ? p
        : {
            ...p,
            environments: p.environments.map((env) =>
              env.name !== envName
                ? env
                : { ...env, secretKeys: (env.secretKeys ?? []).filter((k) => k !== secretKey) }
            ),
            updatedAt: new Date().toISOString(),
          }
    );
    pushAudit(
      createProjectAuditEvent({
        action: 'project-secret-updated',
        projectId: id,
        actorId: auth.actorId,
        summary: `Deleted secret "${secretKey}" from project "${id}" (${envName}).`,
      })
    );
    persistNow();
    res.json({ ok: true, projectId: id, envName, key: secretKey });
  };

  app.get('/api/studio/projects', listProjectsHandler);
  app.post('/api/studio/projects', jsonBody, createProjectHandler);
  app.get('/api/studio/projects/my-default', getMyDefaultProjectHandler);
  app.post('/api/studio/auth/accounts/:userId/default-project', jsonBody, provisionAccountDefaultProjectHandler);
  app.get('/api/studio/projects/:id', getProjectHandler);
  app.patch('/api/studio/projects/:id', jsonBody, patchProjectHandler);
  app.delete('/api/studio/projects/:id', deleteProjectHandler);
  app.post('/api/studio/projects/:id/archive', archiveProjectHandler);
  app.post('/api/studio/projects/:id/set-root', setRootHandler);
  app.get('/api/studio/projects/:id/content', getProjectContentHandler);
  app.post('/api/studio/projects/:id/content', jsonBody, createProjectContentHandler);
  app.get('/api/studio/projects/:id/extensions', getProjectExtensionsHandler);
  app.post('/api/studio/projects/:id/plugins/:pluginId/install', installProjectPluginHandler);
  app.post('/api/studio/projects/:id/plugins/:pluginId/activate', activateProjectPluginHandler);
  app.post('/api/studio/projects/:id/plugins/:pluginId/deactivate', deactivateProjectPluginHandler);
  app.delete('/api/studio/projects/:id/plugins/:pluginId', uninstallProjectPluginHandler);
  app.get('/api/studio/projects/:id/plugins/:pluginId/config', getProjectPluginConfigHandler);
  app.put('/api/studio/projects/:id/plugins/:pluginId/config', jsonBody, putProjectPluginConfigHandler);
  app.post('/api/studio/projects/:id/themes/:themeId/install', installProjectThemeHandler);
  app.put('/api/studio/projects/:id/themes/:themeId/activate', activateProjectThemeHandler);
  app.get('/api/studio/projects/:id/themes/:themeId/config', getProjectThemeConfigHandler);
  app.put('/api/studio/projects/:id/themes/:themeId/config', jsonBody, putProjectThemeConfigHandler);
  app.delete('/api/studio/projects/:id/themes/:themeId', uninstallProjectThemeHandler);
  app.put('/api/studio/projects/:id/env/:envName', jsonBody, putProjectEnvHandler);
  app.get('/api/studio/projects/:id/secrets/:envName', listProjectSecretsHandler);
  app.put('/api/studio/projects/:id/secrets/:envName/:key', jsonBody, putProjectSecretHandler);
  app.delete('/api/studio/projects/:id/secrets/:envName/:key', deleteProjectSecretHandler);
  app.post('/api/studio/projects/:id/domains/:domainId/verify', verifyDomainHandler);
  app.post('/api/studio/projects/:id/domains/:domainId/probe-tls', probeDomainTlsHandler);
  app.post('/api/studio/projects/:id/dns/cloudflare-sync', jsonBody, syncCloudflareDnsHandler);
  app.post('/api/studio/projects/:id/dns/digitalocean-sync', jsonBody, syncDigitalOceanDnsHandler);
  app.get('/api/studio/dns-adapters', listDnsAdaptersHandler);
  app.post('/api/studio/projects/:id/members', jsonBody, upsertMemberHandler);
  app.delete('/api/studio/projects/:id/members/:userId', removeMemberHandler);
  app.post('/api/studio/projects/:id/api-keys', jsonBody, createApiKeyHandler);
  app.delete('/api/studio/projects/:id/api-keys/:keyId', revokeApiKeyHandler);
  app.get('/api/studio/projects/:id/health', projectHealthHandler);
  app.get('/api/studio/projects/:id/backups', listBackupsHandler);
  app.post('/api/studio/projects/:id/backups', jsonBody, createBackupHandler);
  app.put('/api/studio/projects/:id/backups/policy', jsonBody, updateBackupPolicyHandler);
  app.get('/api/studio/projects/:id/backups/:backupId/download', downloadBackupHandler);
  app.post('/api/studio/projects/:id/backups/:backupId/restore', jsonBody, restoreBackupHandler);
  app.delete('/api/studio/projects/:id/backups/:backupId', deleteBackupHandler);
  app.get('/api/studio/blueprints', listBlueprintsHandler);
  app.get('/api/studio/resolve', resolveRouteHandler);
  app.get('/api/studio/audit', listAuditHandler);

  return {
    routes: [
      'GET /api/studio/projects',
      'POST /api/studio/projects',
      'GET /api/studio/projects/my-default',
      'POST /api/studio/auth/accounts/:userId/default-project',
      'GET /api/studio/projects/:id',
      'PATCH /api/studio/projects/:id',
      'DELETE /api/studio/projects/:id',
      'POST /api/studio/projects/:id/archive',
      'POST /api/studio/projects/:id/set-root',
      'GET /api/studio/projects/:id/content',
      'POST /api/studio/projects/:id/content',
      'GET /api/studio/projects/:id/extensions',
      'POST /api/studio/projects/:id/plugins/:pluginId/install',
      'POST /api/studio/projects/:id/plugins/:pluginId/activate',
      'POST /api/studio/projects/:id/plugins/:pluginId/deactivate',
      'DELETE /api/studio/projects/:id/plugins/:pluginId',
      'GET /api/studio/projects/:id/plugins/:pluginId/config',
      'PUT /api/studio/projects/:id/plugins/:pluginId/config',
      'POST /api/studio/projects/:id/themes/:themeId/install',
      'PUT /api/studio/projects/:id/themes/:themeId/activate',
      'GET /api/studio/projects/:id/themes/:themeId/config',
      'PUT /api/studio/projects/:id/themes/:themeId/config',
      'DELETE /api/studio/projects/:id/themes/:themeId',
      'PUT /api/studio/projects/:id/env/:envName',
      'GET /api/studio/projects/:id/secrets/:envName',
      'PUT /api/studio/projects/:id/secrets/:envName/:key',
      'DELETE /api/studio/projects/:id/secrets/:envName/:key',
      'POST /api/studio/projects/:id/domains/:domainId/verify',
      'POST /api/studio/projects/:id/domains/:domainId/probe-tls',
      'POST /api/studio/projects/:id/dns/cloudflare-sync',
      'POST /api/studio/projects/:id/dns/digitalocean-sync',
      'GET /api/studio/dns-adapters',
      'POST /api/studio/projects/:id/members',
      'DELETE /api/studio/projects/:id/members/:userId',
      'POST /api/studio/projects/:id/api-keys',
      'DELETE /api/studio/projects/:id/api-keys/:keyId',
      'GET /api/studio/projects/:id/health',
      'GET /api/studio/projects/:id/backups',
      'POST /api/studio/projects/:id/backups',
      'PUT /api/studio/projects/:id/backups/policy',
      'GET /api/studio/projects/:id/backups/:backupId/download',
      'POST /api/studio/projects/:id/backups/:backupId/restore',
      'DELETE /api/studio/projects/:id/backups/:backupId',
      'GET /api/studio/blueprints',
      'GET /api/studio/resolve',
      'GET /api/studio/audit',
    ],
    getRootProjectId: () => rootProjectId,
    getProjects: () => [...projects],
    getProjectSecretValue: (projectId: string, envName: string, key: string): string | null => {
      const normalizedKey = key.trim().toUpperCase();
      const envelope = projectSecretsMap.get(projectId)?.[envName]?.[normalizedKey];
      if (!envelope) return null;
      return decryptVaultSecret(envelope, secretAad(projectId, envName, normalizedKey));
    },
    authorizeProjectPermission: authorizeProject,
    provisionAccountDefaultProject,
    onProjectDeleted: (handler: (projectId: string) => void): (() => void) => {
      projectDeletedHooks.push(handler);
      return () => {
        const idx = projectDeletedHooks.indexOf(handler);
        if (idx >= 0) projectDeletedHooks.splice(idx, 1);
      };
    },
    removeUserMemberships: (userId: string): number => {
      const cleanId = safeId(userId);
      if (!cleanId || cleanId === SUPERADMIN_ACTOR_ID) return 0;
      const before = projectMembers.length;
      const removedProjects = projectMembers
        .filter((m) => m.userId === cleanId)
        .map((m) => m.projectId);
      if (removedProjects.length === 0) return 0;
      projectMembers = projectMembers.filter((m) => m.userId !== cleanId);
      for (const projId of removedProjects) {
        pushAudit(
          createProjectAuditEvent({
            action: 'project-member-updated',
            projectId: projId,
            actorId: SUPERADMIN_ACTOR_ID,
            summary: `Removed stale memberships for deleted account "${cleanId}".`,
          })
        );
      }
      persistNow();
      return before - projectMembers.length;
    },
    getProjectCmsSnapshot: (projectId: string): ProjectCmsSnapshot | null => {
      const proj = projects.find((p) => p.id === projectId);
      if (!proj) return null;
      const meta = projectMetaMap.get(projectId);
      const content = projectContentMap.get(projectId) ?? [];
      const members = projectMembers
        .filter((m) => m.projectId === projectId)
        .map((m) => ({
          projectId: m.projectId,
          userId: m.userId,
          roleId: m.roleId,
          addedAt: m.addedAt,
        }));
      return {
        projectId,
        content: content.map((c) => ({ ...c })),
        settings: meta
          ? {
              projectId,
              activeThemeId: meta.activeThemeId,
              enabledPlugins: [...meta.enabledPlugins],
              siteTitle: meta.siteTitle,
              tagline: meta.tagline,
              updatedAt: proj.updatedAt,
            }
          : null,
        members,
        media: [],
      };
    },
    DEFAULT_ROOT_PROJECT_ID,
  };
}
