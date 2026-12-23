import express, { type Express, type Request, type Response } from 'express';
import {
  DEFAULT_PRIMARY_DOMAIN,
  DEFAULT_ROOT_PROJECT_ID,
  canArchiveProject,
  canDeleteProject,
  createProjectAuditEvent,
  createProjectRecord,
  defaultBlueprintRegistry,
  ensureDefaultRootProject,
  normalizeHostname,
  normalizePath,
  reassignRootProject,
  resolveProjectRequest,
  type CreateProjectInput,
  type DnsProviderId,
  type HostingProviderId,
  type ProjectDomainStrategy,
  type ProjectIsolationStrategy,
  type ValdevraProject,
  type ValdevraProjectAuditEvent,
} from '../../packages/cms/projects/src/index.ts';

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

interface StudioProjectStoreOptions {
  primaryRootDomain?: string;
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
const SAFE_PROJECT_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;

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

function getActorId(req: Request): string {
  const headerActor = req.headers['x-valdevra-actor'];
  if (typeof headerActor === 'string' && SAFE_PROJECT_ID.test(headerActor.trim())) {
    return headerActor.trim();
  }
  return 'user-superadmin';
}

export function mountStudioProjectRoutes(app: Express, options: StudioProjectStoreOptions = {}) {
  const primaryRootDomain =
    normalizeHostname(options.primaryRootDomain || process.env.VALDEVRA_ROOT_DOMAIN) ||
    DEFAULT_PRIMARY_DOMAIN;

  const ensured = ensureDefaultRootProject({
    projects: [],
    primaryRootDomain,
    ownerId: 'user-superadmin',
  });

  let projects: ValdevraProject[] = ensured.projects;
  let rootProjectId: string = ensured.rootProjectId;
  let auditLog: ValdevraProjectAuditEvent[] = [...ensured.auditEvents];
  const projectContentMap = new Map<string, IsolatedContentEntry[]>();
  const projectMetaMap = new Map<
    string,
    { activeThemeId: string; enabledPlugins: string[]; siteTitle: string; tagline: string }
  >();

  // Migrate initial root-level content from booted server kernel into Default Root Project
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
  projectMetaMap.set(rootProjectId, {
    activeThemeId: kernelSnap?.activeThemeId || 'valdevra-core-theme',
    enabledPlugins: [...(kernelSnap?.enabledPlugins ?? ['valdevra-core-pro'])],
    siteTitle: kernelSnap?.siteSettings?.siteTitle || 'Default Project',
    tagline: kernelSnap?.siteSettings?.tagline || 'Primary root project hosted on ValdevraCMS Studio.',
  });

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

  const pushAudit = (ev: ValdevraProjectAuditEvent) => {
    auditLog = [ev, ...auditLog].slice(0, 300);
  };

  const jsonBody = express.json({ limit: '2mb' });

  const listProjectsHandler = (_req: Request, res: Response) => {
    res.json({
      primaryRootDomain,
      rootProjectId,
      projects: projects.map((p) => {
        const meta = projectMetaMap.get(p.id);
        const content = projectContentMap.get(p.id) ?? [];
        return {
          ...p,
          activeThemeId: meta?.activeThemeId ?? 'valdevra-core-theme',
          enabledPluginCount: meta?.enabledPlugins.length ?? 0,
          entryCount: content.length,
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
    const meta = projectMetaMap.get(id);
    const content = projectContentMap.get(id) ?? [];
    res.json({
      project,
      rootProjectId,
      runtime: meta ?? null,
      entryCount: content.length,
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

    const input: CreateProjectInput = {
      name,
      slug,
      description: sanitizeText(req.body.description, 500) || undefined,
      icon: sanitizeText(req.body.icon, 40) || undefined,
      category: sanitizeText(req.body.category, 60) || undefined,
      ownerId: getActorId(req),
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
    options.logger?.info('Created Studio project', { projectId: result.project.id, slug: result.project.slug });
    res.status(201).json({ project: result.project, auditEvent: result.auditEvent });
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
    if (!isObjectRecord(req.body)) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }

    // Protect root-domain assignment from being stripped via PATCH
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
      actorId: getActorId(req),
      summary: `Updated project "${updated.name}".`,
    });
    pushAudit(ev);
    res.json({ project: updated, auditEvent: ev });
  };

  const deleteProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const target = projects.find((p) => p.id === id);
    const guard = canDeleteProject(target, rootProjectId, getActorId(req));
    if (!guard.ok) {
      if (guard.auditEvent) pushAudit(guard.auditEvent);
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
    const ev = createProjectAuditEvent({
      action: 'project-deleted',
      projectId: id,
      actorId: getActorId(req),
      summary: `Deleted project "${target!.name}" (${target!.slug}).`,
    });
    pushAudit(ev);
    res.json({ ok: true, deletedProjectId: id, auditEvent: ev });
  };

  const archiveProjectHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const target = projects.find((p) => p.id === id);
    const guard = canArchiveProject(target, rootProjectId, getActorId(req));
    if (!guard.ok) {
      if (guard.auditEvent) pushAudit(guard.auditEvent);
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
      actorId: getActorId(req),
      summary: `${nextStatus === 'archived' ? 'Archived' : 'Restored'} project "${updated.name}".`,
    });
    pushAudit(ev);
    res.json({ ok: true, project: updated, auditEvent: ev });
  };

  const setRootHandler = (req: Request, res: Response) => {
    const id = safeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid project identifier.' });
      return;
    }
    const targetMeta = projectMetaMap.get(id);
    const result = reassignRootProject({
      projects,
      currentRootProjectId: rootProjectId,
      targetProjectId: id,
      primaryRootDomain,
      actorId: getActorId(req),
      actorCanManageRoot: true,
      targetHasValidTheme: targetMeta ? Boolean(targetMeta.activeThemeId) : true,
    });
    pushAudit(result.auditEvent);
    if (!result.ok) {
      const targetExists = projects.some((p) => p.id === id);
      res.status(targetExists ? 409 : 404).json(result);
      return;
    }
    projects = result.projects;
    rootProjectId = result.newRootProjectId ?? rootProjectId;
    res.json({ ...result, rootProjectId });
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

  const listAuditHandler = (_req: Request, res: Response) => {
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
      id: `${id}-entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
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
      'GET /api/studio/blueprints',
      'GET /api/studio/resolve',
      'GET /api/studio/audit',
    ],
    getRootProjectId: () => rootProjectId,
    getProjects: () => [...projects],
    DEFAULT_ROOT_PROJECT_ID,
  };
}
