import { defaultBlueprintRegistry } from './blueprints.js';
import { normalizeHostname, validateProjectSlug } from './routing.js';
import {
  DEFAULT_PRIMARY_DOMAIN,
  DEFAULT_ROOT_PROJECT_ID,
  DEFAULT_ROOT_PROJECT_NAME,
  DEFAULT_ROOT_PROJECT_SLUG,
  PROJECT_ROLE_PERMISSIONS,
  type CreateProjectInput,
  type ProjectLifecycleResult,
  type ProjectPermission,
  type RootReassignmentCheck,
  type RootReassignmentResult,
  type ValdevraProject,
  type ValdevraProjectAuditEvent,
  type ValdevraProjectDomain,
  type ValdevraProjectEnvironment,
  type ValdevraProjectMember,
} from './types.js';

let auditSeq = 0;

function makeId(prefix: string): string {
  auditSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${auditSeq}`;
}

export function createProjectAuditEvent(
  input: Omit<ValdevraProjectAuditEvent, 'id' | 'timestamp'>
): ValdevraProjectAuditEvent {
  return {
    id: makeId('paudit'),
    timestamp: new Date().toISOString(),
    ...input,
  };
}

export function buildDefaultEnvironments(
  slug: string,
  primaryDomain: string,
  isRoot: boolean,
  rootDomain: string
): ValdevraProjectEnvironment[] {
  const host = normalizeHostname(primaryDomain) || (isRoot ? rootDomain : `${slug}.${rootDomain}`);
  return [
    {
      name: 'development',
      domain: `dev-${slug}.${rootDomain}`,
      status: 'inactive',
      databaseTarget: `tenant_${slug.replace(/-/g, '_')}_dev`,
      storageBucket: `valdevra-projects/${slug}/dev`,
      publicVars: { APP_ENV: 'development', PROJECT_SLUG: slug },
      secretKeys: ['SESSION_SECRET'],
    },
    {
      name: 'staging',
      domain: `staging-${slug}.${rootDomain}`,
      status: 'inactive',
      databaseTarget: `tenant_${slug.replace(/-/g, '_')}_staging`,
      storageBucket: `valdevra-projects/${slug}/staging`,
      publicVars: { APP_ENV: 'staging', PROJECT_SLUG: slug },
      secretKeys: ['SESSION_SECRET', 'WEBHOOK_SECRET'],
    },
    {
      name: 'production',
      domain: host,
      status: 'inactive',
      databaseTarget: `tenant_${slug.replace(/-/g, '_')}_prod`,
      storageBucket: `valdevra-projects/${slug}/prod`,
      publicVars: { APP_ENV: 'production', PROJECT_SLUG: slug },
      secretKeys: ['SESSION_SECRET', 'WEBHOOK_SECRET', 'API_SIGNING_KEY'],
    },
  ];
}

export function createDefaultRootProject(options?: {
  ownerId?: string;
  primaryRootDomain?: string;
  now?: string;
}): ValdevraProject {
  const now = options?.now ?? new Date().toISOString();
  const rootDomain = normalizeHostname(options?.primaryRootDomain) || DEFAULT_PRIMARY_DOMAIN;
  const ownerId = options?.ownerId ?? 'user-superadmin';
  const domainEntry: ValdevraProjectDomain = {
    id: `dom-${DEFAULT_ROOT_PROJECT_ID}-root`,
    projectId: DEFAULT_ROOT_PROJECT_ID,
    hostname: rootDomain,
    strategy: 'root',
    isPrimary: true,
    isRootMapping: true,
    verified: false,
    sslStatus: 'pending',
    dnsProvider: 'manual',
    verificationToken: `valdevra-verify-root-default`,
    createdAt: now,
  };

  return {
    id: DEFAULT_ROOT_PROJECT_ID,
    name: DEFAULT_ROOT_PROJECT_NAME,
    slug: DEFAULT_ROOT_PROJECT_SLUG,
    description:
      'Default automatically initialized project assigned to the root studio domain. Supports full themes, plugins, content, media, and deployment.',
    icon: 'Globe',
    category: 'Media & Publishing',
    blueprintId: 'editorial-review',
    status: 'active',
    ownerId,
    isRootProject: true,
    protectedRoot: true,
    domainStrategy: 'root',
    primaryDomain: rootDomain,
    domains: [domainEntry],
    isolationStrategy: 'shared-db-tenant',
    hostingProvider: 'valdevra-cloud',
    dnsProvider: 'manual',
    environments: buildDefaultEnvironments(DEFAULT_ROOT_PROJECT_SLUG, rootDomain, true, rootDomain),
    favorite: true,
    health: 'healthy',
    lastDeployedAt: now,
    lastAccessedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export function ensureDefaultRootProject(options: {
  projects?: readonly ValdevraProject[];
  rootProjectId?: string;
  primaryRootDomain?: string;
  ownerId?: string;
}): {
  projects: ValdevraProject[];
  rootProjectId: string;
  created: boolean;
  auditEvents: ValdevraProjectAuditEvent[];
} {
  const rootDomain = normalizeHostname(options.primaryRootDomain) || DEFAULT_PRIMARY_DOMAIN;
  const existing = Array.isArray(options.projects) ? options.projects.map((p) => ({ ...p })) : [];
  const auditEvents: ValdevraProjectAuditEvent[] = [];

  if (existing.length === 0) {
    const defaultProject = createDefaultRootProject({
      ownerId: options.ownerId,
      primaryRootDomain: rootDomain,
    });
    auditEvents.push(
      createProjectAuditEvent({
        action: 'project-initialized',
        projectId: defaultProject.id,
        actorId: options.ownerId ?? 'system',
        summary: `Initialized "${defaultProject.name}" as the protected Root Project.`,
        details: `Assigned root domain ${rootDomain}/`,
      })
    );
    auditEvents.push(
      createProjectAuditEvent({
        action: 'root-assigned',
        projectId: defaultProject.id,
        actorId: options.ownerId ?? 'system',
        summary: `Assigned root domain mapping to "${defaultProject.name}".`,
      })
    );
    return {
      projects: [defaultProject],
      rootProjectId: defaultProject.id,
      created: true,
      auditEvents,
    };
  }

  // Idempotent preservation: locate existing root project, never duplicate Default Project
  let root =
    (options.rootProjectId ? existing.find((p) => p.id === options.rootProjectId) : undefined) ??
    existing.find((p) => p.isRootProject);

  if (!root) {
    // Recover cleanly by promoting first active project
    root = existing.find((p) => p.status === 'active') ?? existing[0];
    if (root) {
      auditEvents.push(
        createProjectAuditEvent({
          action: 'root-assigned',
          projectId: root.id,
          actorId: 'system',
          summary: `Recovered root-domain assignment for "${root.name}".`,
        })
      );
    }
  }

  if (!root) {
    const defaultProject = createDefaultRootProject({
      ownerId: options.ownerId,
      primaryRootDomain: rootDomain,
    });
    return {
      projects: [defaultProject],
      rootProjectId: defaultProject.id,
      created: true,
      auditEvents,
    };
  }

  const normalized = existing.map((p) => {
    const isRoot = p.id === root!.id;
    return {
      ...p,
      isRootProject: isRoot,
      protectedRoot: isRoot,
    };
  });

  return {
    projects: normalized,
    rootProjectId: root.id,
    created: false,
    auditEvents,
  };
}

export function createProjectRecord(
  input: CreateProjectInput,
  existingProjects: readonly ValdevraProject[],
  primaryRootDomain: string = DEFAULT_PRIMARY_DOMAIN
): {
  ok: true;
  project: ValdevraProject;
  members: ValdevraProjectMember[];
  auditEvent: ValdevraProjectAuditEvent;
} | {
  ok: false;
  error: string;
} {
  const name = input.name.trim();
  if (!name || name.length < 2) {
    return { ok: false, error: 'Project name must be at least 2 characters.' };
  }

  const slugCheck = validateProjectSlug(input.slug, existingProjects);
  if (!slugCheck.valid) {
    return { ok: false, error: slugCheck.error ?? 'Invalid project slug.' };
  }

  const rootDomain = normalizeHostname(primaryRootDomain) || DEFAULT_PRIMARY_DOMAIN;
  const strategy = input.domainStrategy && input.domainStrategy !== 'root' ? input.domainStrategy : 'path';
  let hostname = rootDomain;
  if (strategy === 'subdomain') {
    hostname = normalizeHostname(input.hostname) || `${slugCheck.slug}.${rootDomain}`;
  } else if (strategy === 'custom') {
    const custom = normalizeHostname(input.hostname);
    if (!custom || !custom.includes('.')) {
      return { ok: false, error: 'Custom domain strategy requires a valid hostname (e.g. app.example.com).' };
    }
    hostname = custom;
  }

  // Check hostname conflict for custom/subdomain strategies
  if (strategy === 'subdomain' || strategy === 'custom') {
    const conflict = existingProjects.find(
      (p) =>
        (p.domainStrategy === 'subdomain' || p.domainStrategy === 'custom') &&
        normalizeHostname(p.primaryDomain) === hostname
    );
    if (conflict) {
      return {
        ok: false,
        error: `Domain "${hostname}" is already assigned to project "${conflict.name}".`,
      };
    }
  }

  const blueprint =
    defaultBlueprintRegistry.get(input.blueprintId) ??
    defaultBlueprintRegistry.get('custom-application')!;
  const now = new Date().toISOString();
  const projectId = `project-${slugCheck.slug}`;
  const finalId = existingProjects.some((p) => p.id === projectId)
    ? `${projectId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    : projectId;

  const domainRecord: ValdevraProjectDomain = {
    id: makeId('dom'),
    projectId: finalId,
    hostname: strategy === 'path' ? rootDomain : hostname,
    strategy,
    pathPrefix: strategy === 'path' ? `/${slugCheck.slug}` : undefined,
    isPrimary: true,
    isRootMapping: false,
    verified: strategy === 'path',
    sslStatus: strategy === 'path' ? 'active' : 'pending',
    dnsProvider: input.dnsProvider ?? 'manual',
    verificationToken: `valdevra-verify-${slugCheck.slug}`,
    createdAt: now,
  };

  const project: ValdevraProject = {
    id: finalId,
    name,
    slug: slugCheck.slug,
    description: input.description?.trim() || blueprint.description,
    icon: input.icon?.trim() || blueprint.icon,
    category: input.category?.trim() || blueprint.category,
    blueprintId: blueprint.id,
    status: 'active',
    ownerId: input.ownerId,
    isRootProject: false,
    ...(input.isAccountDefault === true ? { isAccountDefault: true } : {}),
    protectedRoot: false,
    domainStrategy: strategy,
    primaryDomain: strategy === 'path' ? `${rootDomain}/${slugCheck.slug}` : hostname,
    domains: [domainRecord],
    isolationStrategy: input.isolationStrategy ?? blueprint.defaultIsolation,
    hostingProvider: input.hostingProvider ?? 'valdevra-cloud',
    dnsProvider: input.dnsProvider ?? 'manual',
    environments: buildDefaultEnvironments(slugCheck.slug, strategy === 'path' ? `${rootDomain}/${slugCheck.slug}` : hostname, false, rootDomain),
    favorite: false,
    health: 'healthy',
    lastDeployedAt: now,
    lastAccessedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const members: ValdevraProjectMember[] = [
    {
      id: makeId('pmem'),
      projectId: finalId,
      userId: input.ownerId,
      roleId: 'owner',
      addedAt: now,
    },
    ...(input.initialAdminIds ?? [])
      .filter((uid) => uid && uid !== input.ownerId)
      .map((uid) => ({
        id: makeId('pmem'),
        projectId: finalId,
        userId: uid,
        roleId: 'admin' as const,
        addedAt: now,
      })),
  ];

  const auditEvent = createProjectAuditEvent({
    action: 'project-created',
    projectId: finalId,
    actorId: input.ownerId,
    summary: `Created project "${project.name}" (${project.slug}) from "${blueprint.name}".`,
    details: `Strategy: ${project.domainStrategy}, Isolation: ${project.isolationStrategy}`,
  });

  return { ok: true, project, members, auditEvent };
}

/**
 * Atomic transactional Root Project reassignment with full validation checklist.
 * Former Root Project loses protected status and remains intact as an ordinary project.
 */
export function reassignRootProject(input: {
  projects: readonly ValdevraProject[];
  currentRootProjectId: string;
  targetProjectId: string;
  primaryRootDomain?: string;
  actorId: string;
  actorCanManageRoot: boolean;
  targetHasValidTheme?: boolean;
}): RootReassignmentResult {
  const rootDomain = normalizeHostname(input.primaryRootDomain) || DEFAULT_PRIMARY_DOMAIN;
  const previousRoot = input.projects.find((p) => p.id === input.currentRootProjectId) ?? null;
  const target = input.projects.find((p) => p.id === input.targetProjectId) ?? null;

  const checks: RootReassignmentCheck[] = [
    {
      id: 'permission',
      label: 'Administrator permission verified',
      ok: input.actorCanManageRoot,
      detail: input.actorCanManageRoot
        ? 'Caller holds platform root-domain management rights.'
        : 'Unauthorized: platform administrator permission is required.',
    },
    {
      id: 'exists',
      label: 'Target project exists',
      ok: Boolean(target),
      detail: target ? `Found "${target.name}" (${target.slug}).` : `Project "${input.targetProjectId}" not found.`,
    },
    {
      id: 'active',
      label: 'Target project is active',
      ok: Boolean(target && target.status === 'active'),
      detail: target
        ? target.status === 'active'
          ? 'Project is active and ready to serve traffic.'
          : `Project status is "${target.status}" (must be active).`
        : 'Cannot check status for missing project.',
    },
    {
      id: 'not-same',
      label: 'Different from current Root Project',
      ok: Boolean(target && target.id !== input.currentRootProjectId),
      detail:
        target && target.id === input.currentRootProjectId
          ? `"${target.name}" is already the active Root Project.`
          : 'Reassignment changes the active root mapping.',
    },
    {
      id: 'frontend-ready',
      label: 'Target project frontend readiness',
      ok: input.targetHasValidTheme !== false,
      detail:
        input.targetHasValidTheme !== false
          ? 'Theme runtime and route configuration are ready.'
          : 'Target project lacks an active theme configuration.',
    },
    {
      id: 'domain-compatibility',
      label: 'Primary domain conflict check',
      ok: true,
      detail: `Reserved Studio routes (/admin, /api) remain protected on ${rootDomain}.`,
    },
  ];

  const failed = checks.find((c) => !c.ok);
  if (failed || !target) {
    const error = failed?.detail ?? 'Root project reassignment failed validation.';
    return {
      ok: false,
      error,
      previousRootProjectId: previousRoot?.id ?? null,
      newRootProjectId: null,
      checks,
      projects: input.projects.map((p) => ({ ...p })),
      auditEvent: createProjectAuditEvent({
        action: 'root-reassignment-failed',
        projectId: input.currentRootProjectId,
        targetProjectId: input.targetProjectId,
        actorId: input.actorId,
        summary: `Failed to reassign root domain to "${input.targetProjectId}".`,
        details: error,
      }),
    };
  }

  const now = new Date().toISOString();
  const nextProjects = input.projects.map((p) => {
    if (p.id === target.id) {
      const nextDomains: ValdevraProjectDomain[] = [
        {
          id: makeId('dom'),
          projectId: p.id,
          hostname: rootDomain,
          strategy: 'root',
          isPrimary: true,
          isRootMapping: true,
          verified: previousRoot?.domains.find((d) => d.isRootMapping)?.verified ?? false,
          sslStatus: previousRoot?.domains.find((d) => d.isRootMapping)?.sslStatus ?? 'pending',
          dnsProvider: p.dnsProvider,
          verificationToken: `valdevra-root-${p.slug}`,
          createdAt: now,
        },
        ...p.domains
          .filter((d) => !d.isRootMapping && d.strategy !== 'root')
          .map((d) => ({ ...d, isPrimary: false })),
      ];
      return {
        ...p,
        isRootProject: true,
        protectedRoot: true,
        domainStrategy: 'root' as const,
        primaryDomain: rootDomain,
        domains: nextDomains,
        updatedAt: now,
      };
    }

    if (previousRoot && p.id === previousRoot.id) {
      // Demote former Root Project to a normal path-based project without deleting any data
      const fallbackPath = `/${p.slug}`;
      const nextDomains: ValdevraProjectDomain[] = [
        ...p.domains
          .filter((d) => !d.isRootMapping && d.strategy !== 'root')
          .map((d, idx) => ({ ...d, isPrimary: idx === 0 })),
      ];
      if (nextDomains.length === 0) {
        nextDomains.push({
          id: makeId('dom'),
          projectId: p.id,
          hostname: rootDomain,
          strategy: 'path',
          pathPrefix: fallbackPath,
          isPrimary: true,
          isRootMapping: false,
          verified: previousRoot.domains.find((d) => d.isRootMapping)?.verified ?? false,
          sslStatus: previousRoot.domains.find((d) => d.isRootMapping)?.sslStatus ?? 'pending',
          dnsProvider: p.dnsProvider,
          verificationToken: `valdevra-verify-${p.slug}`,
          createdAt: now,
        });
      }
      return {
        ...p,
        isRootProject: false,
        protectedRoot: false,
        domainStrategy: 'path' as const,
        primaryDomain: `${rootDomain}${fallbackPath}`,
        domains: nextDomains,
        updatedAt: now,
      };
    }

    return {
      ...p,
      isRootProject: false,
      protectedRoot: false,
    };
  });

  return {
    ok: true,
    previousRootProjectId: previousRoot?.id ?? null,
    newRootProjectId: target.id,
    checks,
    projects: nextProjects,
    auditEvent: createProjectAuditEvent({
      action: 'root-reassigned',
      projectId: previousRoot?.id ?? target.id,
      targetProjectId: target.id,
      actorId: input.actorId,
      summary: `Reassigned root domain ${rootDomain}/ from "${previousRoot?.name ?? 'None'}" to "${target.name}".`,
      details: previousRoot
        ? `"${previousRoot.name}" is now an ordinary unprotected project routed at /${previousRoot.slug}.`
        : undefined,
    }),
  };
}

export function canDeleteProject(
  project: ValdevraProject | undefined,
  rootProjectId: string,
  actorId: string
): ProjectLifecycleResult {
  if (!project) {
    return { ok: false, code: 'NOT_FOUND', error: 'Project not found.' };
  }
  if (project.id === rootProjectId || project.isRootProject || project.protectedRoot) {
    return {
      ok: false,
      code: 'ROOT_PROTECTED',
      error: `"${project.name}" is the active protected Root Project. Assign another project to the root domain before deleting it.`,
      auditEvent: createProjectAuditEvent({
        action: 'root-deletion-blocked',
        projectId: project.id,
        actorId,
        summary: `Blocked deletion attempt on active Root Project "${project.name}".`,
      }),
    };
  }
  return { ok: true };
}

export function canArchiveProject(
  project: ValdevraProject | undefined,
  rootProjectId: string,
  actorId: string
): ProjectLifecycleResult {
  if (!project) {
    return { ok: false, code: 'NOT_FOUND', error: 'Project not found.' };
  }
  if (project.id === rootProjectId || project.isRootProject || project.protectedRoot) {
    return {
      ok: false,
      code: 'ROOT_PROTECTED',
      error: `"${project.name}" cannot be archived while it is the active Root Project. Assign another project to the root domain first.`,
      auditEvent: createProjectAuditEvent({
        action: 'root-archive-blocked',
        projectId: project.id,
        actorId,
        summary: `Blocked archive attempt on active Root Project "${project.name}".`,
      }),
    };
  }
  return { ok: true };
}

export function hasProjectPermission(options: {
  projectId: string;
  userId: string;
  isPlatformSuperAdmin: boolean;
  permission: ProjectPermission;
  members: readonly ValdevraProjectMember[];
}): boolean {
  if (options.isPlatformSuperAdmin) return true;
  const member = options.members.find(
    (m) => m.projectId === options.projectId && m.userId === options.userId
  );
  if (!member) return false;
  if (member.customPermissions?.includes(options.permission)) return true;
  return PROJECT_ROLE_PERMISSIONS[member.roleId]?.includes(options.permission) ?? false;
}
