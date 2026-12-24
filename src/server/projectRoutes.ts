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
  enabledPlugins: string[];
  siteTitle: string;
  tagline: string;
}

interface StoredApiKeyRecord extends ValdevraProjectApiKey {
  /** SHA-256 hex digest of the bearer token — plaintext tokens are never persisted. */
  tokenHash: string;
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
}

export interface StudioProjectStoreOptions {
  primaryRootDomain?: string;
  /** File path for atomic JSON persistence. Pass `null` to disable disk persistence in isolated tests. */
  persistencePath?: string | null;
  /** Override DNS TXT lookup for automated testing. */
  resolveTxtFn?: (hostname: string) => Promise<string[][]>;
  /** Verified server-side session authentication service. When provided, Bearer auth is strictly enforced. */
  authService?: StudioAuthService;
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
const SAFE_PROJECT_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const DEFAULT_PERSISTENCE_PATH = path.resolve(process.cwd(), '.valdevra-data', 'studio-projects.json');
const SUPERADMIN_ACTOR_ID = 'user-superadmin';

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

function stripApiKeyHash(record: StoredApiKeyRecord): ValdevraProjectApiKey {
  const { tokenHash: _unused, ...pub } = record;
  return pub;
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
    };
  } catch {
    return null;
  }
}

function writePersistedState(filePath: string, state: PersistedStudioState): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function mountStudioProjectRoutes(app: Express, options: StudioProjectStoreOptions = {}) {
  const primaryRootDomain =
    normalizeHostname(options.primaryRootDomain || process.env.VALDEVRA_ROOT_DOMAIN) ||
    DEFAULT_PRIMARY_DOMAIN;

  const persistencePath =
    options.persistencePath === null
      ? null
      : options.persistencePath || DEFAULT_PERSISTENCE_PATH;

  const resolveTxt = options.resolveTxtFn ?? ((hostname: string) => dns.resolveTxt(hostname));

  const loaded = persistencePath ? loadPersistedState(persistencePath) : null;

  const ensured = ensureDefaultRootProject({
    projects: loaded?.projects ?? [],
    rootProjectId: loaded?.rootProjectId,
    primaryRootDomain,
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

  // Migrate initial root-level content from booted server kernel only when not already hydrated
  if (!projectContentMap.has(rootProjectId)) {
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
    if (!projectMetaMap.has(rootProjectId)) {
      projectMetaMap.set(rootProjectId, {
        activeThemeId: kernelSnap?.activeThemeId || 'valdevra-core-theme',
        enabledPlugins: [...(kernelSnap?.enabledPlugins ?? ['valdevra-core-pro'])],
        siteTitle: kernelSnap?.siteSettings?.siteTitle || 'Default Project',
        tagline: kernelSnap?.siteSettings?.tagline || 'Primary root project hosted on ValdevraCMS Studio.',
      });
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
  }

  const persistNow = () => {
    if (!persistencePath) return;
    try {
      writePersistedState(persistencePath, {
        version: 1,
        primaryRootDomain,
        rootProjectId,
        projects,
        auditLog,
        projectContent: Object.fromEntries(projectContentMap.entries()),
        projectMeta: Object.fromEntries(projectMetaMap.entries()),
        projectMembers,
        projectDnsRecords: Object.fromEntries(projectDnsMap.entries()),
        projectApiKeys: Object.fromEntries(projectApiKeyMap.entries()),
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
    permission: ProjectPermission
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
    return { ok: true, actorId };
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
      primaryRootDomain,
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
    const actorId = authActor.actorId;
    const input: CreateProjectInput = {
      name,
      slug,
      description: sanitizeText(req.body.description, 500) || undefined,
      icon: sanitizeText(req.body.icon, 40) || undefined,
      category: sanitizeText(req.body.category, 60) || undefined,
      ownerId: actorId,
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

    const result = createProjectRecord(input, projects, primaryRootDomain);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const bp =
      defaultBlueprintRegistry.get(result.project.blueprintId) ??
      defaultBlueprintRegistry.get('custom-application')!;
    const now = new Date().toISOString();
    projects = [...projects, result.project];
    projectMembers = [...projectMembers, ...result.members];
    projectContentMap.set(
      result.project.id,
      bp.defaultPages.map((pg, idx) => ({
        id: `${result.project.id}-page-${idx + 1}`,
        projectId: result.project.id,
        typeId: 'page',
        title: pg.title,
        slug: normalizePath(pg.slug),
        status: 'published',
        excerpt: pg.excerpt,
        updatedAt: now,
      }))
    );
    projectMetaMap.set(result.project.id, {
      activeThemeId: input.themeId || bp.recommendedThemeId || 'valdevra-core-theme',
      enabledPlugins: Array.from(
        new Set(['valdevra-core-pro', ...(bp.requiredPluginIds ?? []), ...(input.pluginIds ?? [])])
      ),
      siteTitle: result.project.name,
      tagline: bp.defaultSiteTagline,
    });
    pushAudit(result.auditEvent);
    persistNow();
    options.logger?.info('Created Studio project', { projectId: result.project.id, slug: result.project.slug });
    res.status(201).json({ project: result.project, members: result.members, auditEvent: result.auditEvent });
  };

  const patchProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const existing = projects.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const auth = authorizeProject(req, res, id, 'projects:settings:write');
    if (!auth.ok) return;
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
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
      const auth = authorizeProject(req, res, id, 'projects:delete');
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
    projectMembers = projectMembers.filter((m) => m.projectId !== id);
    const ev = createProjectAuditEvent({
      action: 'project-deleted',
      projectId: id,
      actorId,
      summary: `Deleted project "${target!.name}" (${target!.slug}).`,
    });
    pushAudit(ev);
    persistNow();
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
      const auth = authorizeProject(req, res, id, 'projects:write');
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
      primaryRootDomain,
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
        ? 'Domain ownership verified via live DNS TXT record. SSL certificate provisioning must still be configured on your hosting proxy/provider.'
        : verificationError,
    });
  };

  const upsertMemberHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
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
    const existing = projectMembers.find((m) => m.projectId === id && m.userId === userId);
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
    const existing = projectMembers.find((m) => m.projectId === id && m.userId === userId);
    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    if (existing.roleId === 'owner') {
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
      },
      externalProbes: {
        hosting: project.hostingProvider === 'valdevra-cloud' ? 'local-runtime' : 'unconfigured',
        dnsProvider: project.dnsProvider === 'manual' ? 'manual-dns' : 'unconfigured',
        sslMonitoring: 'unconfigured',
        note: 'External hosting, DNS API automation, and live TLS certificate probes are not configured in this environment.',
      },
    });
  };

  const listBlueprintsHandler = (_req: Request, res: Response) => {
    res.json({ blueprints: defaultBlueprintRegistry.list() });
  };

  const resolveRouteHandler = (req: Request, res: Response) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '/';
    const rawHost =
      typeof req.query.host === 'string'
        ? req.query.host
        : typeof req.headers.host === 'string'
          ? req.headers.host
          : primaryRootDomain;
    const resolution = resolveProjectRequest({
      pathname: rawPath,
      hostname: rawHost,
      primaryRootDomain,
      projects,
      rootProjectId,
    });
    res.json({
      primaryRootDomain,
      rootProjectId,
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

  app.get('/api/studio/projects', listProjectsHandler);
  app.post('/api/studio/projects', jsonBody, createProjectHandler);
  app.get('/api/studio/projects/:id', getProjectHandler);
  app.patch('/api/studio/projects/:id', jsonBody, patchProjectHandler);
  app.delete('/api/studio/projects/:id', deleteProjectHandler);
  app.post('/api/studio/projects/:id/archive', archiveProjectHandler);
  app.post('/api/studio/projects/:id/set-root', setRootHandler);
  app.get('/api/studio/projects/:id/content', getProjectContentHandler);
  app.post('/api/studio/projects/:id/content', jsonBody, createProjectContentHandler);
  app.post('/api/studio/projects/:id/domains/:domainId/verify', verifyDomainHandler);
  app.post('/api/studio/projects/:id/members', jsonBody, upsertMemberHandler);
  app.delete('/api/studio/projects/:id/members/:userId', removeMemberHandler);
  app.post('/api/studio/projects/:id/api-keys', jsonBody, createApiKeyHandler);
  app.delete('/api/studio/projects/:id/api-keys/:keyId', revokeApiKeyHandler);
  app.get('/api/studio/projects/:id/health', projectHealthHandler);
  app.get('/api/studio/blueprints', listBlueprintsHandler);
  app.get('/api/studio/resolve', resolveRouteHandler);
  app.get('/api/studio/audit', listAuditHandler);

  return {
    routes: [
      'GET /api/studio/projects',
      'POST /api/studio/projects',
      'GET /api/studio/projects/:id',
      'PATCH /api/studio/projects/:id',
      'DELETE /api/studio/projects/:id',
      'POST /api/studio/projects/:id/archive',
      'POST /api/studio/projects/:id/set-root',
      'GET /api/studio/projects/:id/content',
      'POST /api/studio/projects/:id/content',
      'POST /api/studio/projects/:id/domains/:domainId/verify',
      'POST /api/studio/projects/:id/members',
      'DELETE /api/studio/projects/:id/members/:userId',
      'POST /api/studio/projects/:id/api-keys',
      'DELETE /api/studio/projects/:id/api-keys/:keyId',
      'GET /api/studio/projects/:id/health',
      'GET /api/studio/blueprints',
      'GET /api/studio/resolve',
      'GET /api/studio/audit',
    ],
    getRootProjectId: () => rootProjectId,
    getProjects: () => [...projects],
    authorizeProjectPermission: authorizeProject,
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
