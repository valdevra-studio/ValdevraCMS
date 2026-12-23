import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ROOT_PROJECT_ID,
  canArchiveProject,
  canDeleteProject,
  createProjectRecord,
  ensureDefaultRootProject,
  hasProjectPermission,
  reassignRootProject,
  resolveProjectRequest,
  validateProjectSlug,
} from './index.js';

test('ensureDefaultRootProject creates Default Project once and stays idempotent', () => {
  const first = ensureDefaultRootProject({
    projects: [],
    primaryRootDomain: 'studio.example.com',
  });
  assert.equal(first.created, true);
  assert.equal(first.projects.length, 1);
  assert.equal(first.rootProjectId, DEFAULT_ROOT_PROJECT_ID);
  assert.equal(first.projects[0]?.isRootProject, true);
  assert.equal(first.projects[0]?.protectedRoot, true);

  const second = ensureDefaultRootProject({
    projects: first.projects,
    rootProjectId: first.rootProjectId,
    primaryRootDomain: 'studio.example.com',
  });
  assert.equal(second.created, false);
  assert.equal(second.projects.length, 1);
  assert.equal(second.rootProjectId, DEFAULT_ROOT_PROJECT_ID);
});

test('validateProjectSlug blocks reserved Studio slugs and duplicates', () => {
  assert.equal(validateProjectSlug('admin').valid, false);
  assert.equal(validateProjectSlug('api').valid, false);
  assert.equal(validateProjectSlug('projects').valid, false);
  assert.equal(validateProjectSlug('client-portal').valid, true);
});

test('resolveProjectRequest honors routing precedence rules', () => {
  const ensured = ensureDefaultRootProject({
    projects: [],
    primaryRootDomain: 'domain.com',
  });
  const createdPath = createProjectRecord(
    {
      name: 'Docs Portal',
      slug: 'docs-portal',
      ownerId: 'user-1',
      blueprintId: 'documentation-portal',
      domainStrategy: 'path',
    },
    ensured.projects,
    'domain.com'
  );
  assert.equal(createdPath.ok, true);
  const createdCustom = createProjectRecord(
    {
      name: 'Acme Store',
      slug: 'acme-store',
      ownerId: 'user-1',
      blueprintId: 'ecommerce-storefront',
      domainStrategy: 'custom',
      hostname: 'shop.acme.com',
    },
    createdPath.ok ? [...ensured.projects, createdPath.project] : ensured.projects,
    'domain.com'
  );
  assert.equal(createdCustom.ok, true);
  const all = [
    ...ensured.projects,
    ...(createdPath.ok ? [createdPath.project] : []),
    ...(createdCustom.ok ? [createdCustom.project] : []),
  ];

  assert.equal(
    resolveProjectRequest({ pathname: '/admin/projects', hostname: 'domain.com', projects: all, rootProjectId: ensured.rootProjectId }).kind,
    'reserved-admin'
  );
  assert.equal(
    resolveProjectRequest({ pathname: '/api/health', hostname: 'domain.com', projects: all, rootProjectId: ensured.rootProjectId }).kind,
    'reserved-api'
  );
  assert.equal(
    resolveProjectRequest({ pathname: '/pricing', hostname: 'shop.acme.com', projects: all, rootProjectId: ensured.rootProjectId }).kind,
    'domain-match'
  );
  const pathRes = resolveProjectRequest({
    pathname: '/docs-portal/getting-started',
    hostname: 'domain.com',
    projects: all,
    rootProjectId: ensured.rootProjectId,
  });
  assert.equal(pathRes.kind, 'path-project');
  assert.equal(pathRes.projectSlug, 'docs-portal');
  assert.equal(pathRes.projectPath, '/getting-started');

  const rootRes = resolveProjectRequest({
    pathname: '/',
    hostname: 'domain.com',
    projects: all,
    rootProjectId: ensured.rootProjectId,
  });
  assert.equal(rootRes.kind, 'root-project');
  assert.equal(rootRes.projectId, DEFAULT_ROOT_PROJECT_ID);
});

test('root project is protected until reassigned, then former root can be deleted', () => {
  const init = ensureDefaultRootProject({ projects: [], primaryRootDomain: 'domain.com' });
  const defaultProj = init.projects[0]!;

  assert.equal(canDeleteProject(defaultProj, init.rootProjectId, 'u1').code, 'ROOT_PROTECTED');
  assert.equal(canArchiveProject(defaultProj, init.rootProjectId, 'u1').code, 'ROOT_PROTECTED');

  const second = createProjectRecord(
    {
      name: 'New Flagship',
      slug: 'new-flagship',
      ownerId: 'u1',
      blueprintId: 'marketing-website',
      domainStrategy: 'path',
    },
    init.projects,
    'domain.com'
  );
  assert.equal(second.ok, true);
  if (!second.ok) return;

  const swap = reassignRootProject({
    projects: [...init.projects, second.project],
    currentRootProjectId: init.rootProjectId,
    targetProjectId: second.project.id,
    primaryRootDomain: 'domain.com',
    actorId: 'u1',
    actorCanManageRoot: true,
    targetHasValidTheme: true,
  });
  assert.equal(swap.ok, true);
  assert.equal(swap.newRootProjectId, second.project.id);

  const demotedDefault = swap.projects.find((p) => p.id === DEFAULT_ROOT_PROJECT_ID)!;
  const promotedFlagship = swap.projects.find((p) => p.id === second.project.id)!;
  assert.equal(demotedDefault.isRootProject, false);
  assert.equal(demotedDefault.protectedRoot, false);
  assert.equal(promotedFlagship.isRootProject, true);
  assert.equal(canDeleteProject(demotedDefault, swap.newRootProjectId!, 'u1').ok, true);
  assert.equal(canDeleteProject(promotedFlagship, swap.newRootProjectId!, 'u1').code, 'ROOT_PROTECTED');
});

test('hasProjectPermission honors super-admin override and scoped roles', () => {
  const members = [{ id: 'm1', projectId: 'p1', userId: 'u-ed', roleId: 'editor' as const, addedAt: '' }];
  assert.equal(
    hasProjectPermission({ projectId: 'p1', userId: 'u-ed', isPlatformSuperAdmin: false, permission: 'projects:content:write', members }),
    true
  );
  assert.equal(
    hasProjectPermission({ projectId: 'p1', userId: 'u-ed', isPlatformSuperAdmin: false, permission: 'projects:delete', members }),
    false
  );
  assert.equal(
    hasProjectPermission({ projectId: 'p1', userId: 'u-admin', isPlatformSuperAdmin: true, permission: 'projects:delete', members }),
    true
  );
});
