/**
 * Inert Framework Packages Catalog metadata projection.
 *
 * ZERO STUDIO RUNTIME IMPACT:
 * - Contains ONLY static, inert metadata records (never imports package runtimes,
 *   never executes lifecycle hooks, never installs or activates packages).
 * - Preserves original IDs, metadata, versions, dependencies, compatibility, and
 *   historical provenance from the retired `valdevra-packages-registry` plugin
 *   while keeping the Master Plugin Registry independent and intact.
 */
import { PACKAGES_150_CATALOG, PACKAGE_CATEGORIES } from './frameworkPackages150Data';

export const FRAMEWORK_PACKAGE_CATALOG_TAG = 'framework-package' as const;
export const FRAMEWORK_PACKAGES_CATEGORY_ID = 'framework-packages' as const;
export const FRAMEWORK_PACKAGES_MIGRATION_SOURCE = 'valdevra-packages-registry' as const;
export const FRAMEWORK_PACKAGES_MIGRATION_VERSION = '1.0.0' as const;

export const VALDEVRA_ORGANIZATION_NAME = 'Valdevra' as const;
export const VALDEVRA_ORGANIZATION_SCOPE = '@valdevra' as const;
export const DISALLOWED_FIRST_PARTY_SCOPES = Object.freeze([
  '@valdevra-studio',
  '@valdevrajs',
  '@valdevracms',
  '@valdevra-cms',
] as const);

export interface ValdevraCmsAliasEntry {
  readonly legacyWorkspaceName: string;
  readonly canonicalNpmName: string;
  readonly reason: string;
  readonly status: 'compatibility-alias';
}

export function extractPackageScope(pkgName: string): string | null {
  const trimmed = pkgName.trim();
  if (!trimmed.startsWith('@')) return null;
  const slash = trimmed.indexOf('/');
  return slash > 1 ? trimmed.slice(0, slash) : null;
}

export function validatePackageOrganizationScope(
  pkgName: string,
  origin: 'framework' | 'account-owned' | 'imported'
): { ok: true; scope: string | null; organization: string; isFirstParty: boolean } | { ok: false; status: number; code: string; error: string } {
  const trimmed = pkgName.trim();
  const scope = extractPackageScope(trimmed);
  const lowerScope = scope?.toLowerCase() ?? null;

  if (lowerScope && (DISALLOWED_FIRST_PARTY_SCOPES as readonly string[]).includes(lowerScope)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_FIRST_PARTY_SCOPE',
      error: `Scope "${scope}" is not permitted. Official first-party Valdevra packages must use "${VALDEVRA_ORGANIZATION_SCOPE}".`,
    };
  }

  if (origin === 'imported') {
    if (lowerScope === VALDEVRA_ORGANIZATION_SCOPE) {
      return {
        ok: false,
        status: 403,
        code: 'RESERVED_FIRST_PARTY_SCOPE',
        error: `Third-party imports cannot claim the official "${VALDEVRA_ORGANIZATION_SCOPE}" organization scope.`,
      };
    }
    return {
      ok: true,
      scope,
      organization: scope ? scope.slice(1) : 'Third-Party',
      isFirstParty: false,
    };
  }

  if (origin === 'framework') {
    if (lowerScope !== VALDEVRA_ORGANIZATION_SCOPE) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_FIRST_PARTY_SCOPE',
        error: `First-party Valdevra packages must use the canonical "${VALDEVRA_ORGANIZATION_SCOPE}/<name>" scope.`,
      };
    }
    return {
      ok: true,
      scope: VALDEVRA_ORGANIZATION_SCOPE,
      organization: VALDEVRA_ORGANIZATION_NAME,
      isFirstParty: true,
    };
  }

  // account-owned packages: official if under @valdevra, otherwise custom/account scope
  if (lowerScope === VALDEVRA_ORGANIZATION_SCOPE) {
    return {
      ok: true,
      scope: VALDEVRA_ORGANIZATION_SCOPE,
      organization: VALDEVRA_ORGANIZATION_NAME,
      isFirstParty: true,
    };
  }
  return {
    ok: true,
    scope,
    organization: scope ? scope.slice(1) : 'Account',
    isFirstParty: false,
  };
}

export type FrameworkPackageOrigin =
  | 'migrated-spec'
  | 'workspace-core'
  | 'workspace-cms'
  | 'account-owned'
  | 'imported';

export type PackageVisibility = 'published' | 'private' | 'internal';

export type PackageLifecycleStage =
  | 'DISCOVERED'
  | 'REPOSITORY_ADDED'
  | 'AVAILABLE'
  | 'DOWNLOADED'
  | 'INSTALLED_DISABLED'
  | 'ENABLED'
  | 'DISABLED'
  | 'UPDATE_AVAILABLE'
  | 'UNINSTALLED'
  | 'FAILED';

export interface InertFrameworkPackageSpec {
  readonly id: string;
  readonly name: string;
  readonly npmName: string;
  readonly canonicalNpmName: string;
  readonly legacyWorkspaceName?: string;
  readonly organization: string;
  readonly scope: string;
  readonly isFirstParty: boolean;
  readonly aliasStatus: 'canonical' | 'compatibility-alias' | 'third-party';
  readonly category: string;
  readonly categoryLabel: string;
  readonly description: string;
  readonly version: string;
  readonly publisher: string;
  readonly license: string;
  readonly repoSource: string;
  readonly origin: FrameworkPackageOrigin;
  readonly visibility: PackageVisibility;
  readonly frameworkRange: string;
  readonly sdkApiVersion: string;
  readonly requiredDeps: readonly string[];
  readonly optionalDeps: readonly string[];
  readonly tags: readonly string[];
  readonly documentationSummary: string;
  readonly hasExecutableRuntime: boolean;
  readonly devStatus: string;
  readonly checksum: string;
  readonly requiresApprovalOnInstall: boolean;
  readonly migratedFrom: string;
  readonly updatedAt: string;
}

const CATEGORY_NAME_MAP = new Map<string, string>(
  PACKAGE_CATEGORIES.map((c) => [c.id, c.name])
);

const WORKSPACE_FRAMEWORK_PACKAGES: readonly InertFrameworkPackageSpec[] = Object.freeze(([
  ['@valdevra/types', '1.1.0', 'Zero-dependency shared TypeScript contract types for Valdevra.js.', [], 'workspace-core'],
  ['@valdevra/core', '1.1.0', 'Lightweight microkernel, signals, DI, validator, store, router, and telemetry runtime.', ['@valdevra/types'], 'workspace-core'],
  ['@valdevra/server', '1.1.0', 'Express/HTTP adapter, graceful shutdown, security headers, and SSR helpers.', ['@valdevra/core', '@valdevra/types'], 'workspace-core'],
  ['@valdevra/react', '1.1.0', 'Native React bindings, hooks, and islands bridge for Valdevra.js.', ['@valdevra/core', '@valdevra/types'], 'workspace-core'],
  ['@valdevra/cli', '1.1.0', 'Valdevra.js project scaffolding, build, sync, and inspection CLI.', ['@valdevra/core', '@valdevra/types'], 'workspace-core'],
  ['@valdevra-cms/shared', '1.0.0', 'Shared primitives and utilities across ValdevraCMS packages.', [], 'workspace-cms'],
  ['@valdevra-cms/validation', '1.0.0', 'Schema validation helpers aligned with Valdevra.js validator.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/logger', '1.0.0', 'Structured server and kernel logging utilities.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/cache', '1.0.0', 'Scoped in-memory and pluggable cache namespaces.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/config', '1.0.0', 'Dashboard-first configuration profiles, validation, and safe export.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/storage', '1.0.0', 'Project-scoped storage adapter contracts and safe path guards.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/permissions', '1.0.0', 'Role-based access control and scoped capability evaluation.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/users', '1.0.0', 'User directory and account lifecycle contracts.', ['@valdevra-cms/permissions'], 'workspace-cms'],
  ['@valdevra-cms/content-types', '1.0.0', 'Dynamic content schema and field definitions.', ['@valdevra-cms/validation'], 'workspace-cms'],
  ['@valdevra-cms/content', '1.0.0', 'Structured content CRUD, revisions, and query engine.', ['@valdevra-cms/content-types'], 'workspace-cms'],
  ['@valdevra-cms/media', '1.0.0', 'Media library metadata and asset pipeline.', ['@valdevra-cms/storage'], 'workspace-cms'],
  ['@valdevra-cms/navigation', '1.0.0', 'Hierarchical navigation menu builder and resolver.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/seo', '1.0.0', 'Metadata, canonical URLs, sitemaps, and structured JSON-LD.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/scheduler', '1.0.0', 'Scheduled task registration and safe execution contracts.', ['@valdevra-cms/logger'], 'workspace-cms'],
  ['@valdevra-cms/themes', '1.0.0', 'Frontend website theme registration and contract validation.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/extensions', '1.0.0', 'Extension manifest verification and compatibility helpers.', ['@valdevra-cms/shared'], 'workspace-cms'],
  ['@valdevra-cms/api', '1.0.0', 'Headless CMS REST route contracts and envelopes.', ['@valdevra-cms/content', '@valdevra-cms/permissions'], 'workspace-cms'],
  ['@valdevra-cms/projects', '1.0.0', 'Multi-project records, domain routing, RBAC, and blueprint contracts.', ['@valdevra-cms/permissions'], 'workspace-cms'],
  ['@valdevra-cms/valdevra', '1.0.0', 'Umbrella integration bridge between ValdevraCMS and Valdevra.js.', ['@valdevra/core'], 'workspace-cms'],
  ['@valdevra-cms/core', '1.0.0', 'Headless ValdevraCMS microkernel, DI bindings, and plugin proxy.', ['@valdevra/core', '@valdevra-cms/content', '@valdevra-cms/permissions'], 'workspace-cms'],
] as const).map(([npmName, version, description, deps, origin]): InertFrameworkPackageSpec => {
  const shortId = npmName.replace(/^@/, '').replace('/', '--');
  const isCore = origin === 'workspace-core';
  const isLegacyCmsScope = npmName.startsWith('@valdevra-cms/');
  const canonicalNpmName = isLegacyCmsScope
    ? `${VALDEVRA_ORGANIZATION_SCOPE}/cms-${npmName.slice('@valdevra-cms/'.length)}`
    : npmName;
  return {
    id: shortId,
    name: npmName,
    npmName,
    canonicalNpmName,
    legacyWorkspaceName: isLegacyCmsScope ? npmName : undefined,
    organization: VALDEVRA_ORGANIZATION_NAME,
    scope: VALDEVRA_ORGANIZATION_SCOPE,
    isFirstParty: true,
    aliasStatus: isLegacyCmsScope ? 'compatibility-alias' : 'canonical',
    category: isCore ? 'valdevra-core' : 'valdevra-cms',
    categoryLabel: isCore ? 'Valdevra.js Runtime' : 'ValdevraCMS Package',
    description,
    version,
    publisher: isCore ? 'Valdevra.js Core Team (@valdevra)' : 'ValdevraCMS Core Team (@valdevra)',
    license: 'MIT',
    repoSource: 'valdevra-internal-workspace',
    origin,
    visibility: 'published',
    frameworkRange: '^1.1.0',
    sdkApiVersion: '1.1.0',
    requiredDeps: deps,
    optionalDeps: [],
    tags: [
      FRAMEWORK_PACKAGE_CATALOG_TAG,
      VALDEVRA_ORGANIZATION_SCOPE,
      isCore ? 'valdevra-js' : 'valdevra-cms',
      'workspace',
    ],
    documentationSummary: isLegacyCmsScope
      ? `${npmName}@${version} (canonical org identity planned: ${canonicalNpmName}) — Preserved as a compatibility alias so existing workspace imports remain intact. Adding the repository to a project does not install or activate this package inside Studio or other projects.`
      : `${npmName}@${version} — Official ${VALDEVRA_ORGANIZATION_SCOPE} workspace package metadata catalog entry. Adding the repository to a project does not install or activate this package inside Studio or other projects.`,
    hasExecutableRuntime: true,
    devStatus: isLegacyCmsScope ? 'WORKSPACE_COMPATIBILITY_ALIAS' : 'WORKSPACE_PACKAGE',
    checksum: `workspace:${npmName}@${version}`,
    requiresApprovalOnInstall: false,
    migratedFrom: 'local-workspace',
    updatedAt: '2026-12-26',
  };
}));

export const VALDEVRA_CMS_ALIAS_PLAN: readonly ValdevraCmsAliasEntry[] = Object.freeze(
  WORKSPACE_FRAMEWORK_PACKAGES.filter((p) => p.legacyWorkspaceName).map((p) => ({
    legacyWorkspaceName: p.legacyWorkspaceName!,
    canonicalNpmName: p.canonicalNpmName,
    reason: 'Preserve existing packages/cms/* workspace imports & tests while standardizing Catalog identity under @valdevra.',
    status: 'compatibility-alias' as const,
  }))
);

export const MIGRATED_150_FRAMEWORK_PACKAGES: readonly InertFrameworkPackageSpec[] = Object.freeze(
  PACKAGES_150_CATALOG.map((spec): InertFrameworkPackageSpec => ({
    id: spec.id,
    name: spec.name,
    npmName: `${VALDEVRA_ORGANIZATION_SCOPE}/${spec.id}`,
    canonicalNpmName: `${VALDEVRA_ORGANIZATION_SCOPE}/${spec.id}`,
    organization: VALDEVRA_ORGANIZATION_NAME,
    scope: VALDEVRA_ORGANIZATION_SCOPE,
    isFirstParty: true,
    aliasStatus: 'canonical',
    category: spec.category,
    categoryLabel: CATEGORY_NAME_MAP.get(spec.category) ?? spec.category,
    description: spec.description,
    version: spec.version,
    publisher: spec.publisher,
    license: spec.license,
    repoSource: 'valdevra-internal-catalog',
    origin: 'migrated-spec',
    visibility: 'published',
    frameworkRange: spec.frameworkRange,
    sdkApiVersion: spec.sdkApiVersion,
    requiredDeps: spec.requiredDeps.map((d) => `${VALDEVRA_ORGANIZATION_SCOPE}/${d}`),
    optionalDeps: spec.optionalDeps.map((d) => `${VALDEVRA_ORGANIZATION_SCOPE}/${d}`),
    tags: [
      FRAMEWORK_PACKAGE_CATALOG_TAG,
      VALDEVRA_ORGANIZATION_SCOPE,
      spec.category,
      spec.hasExecutableRuntime ? 'validated' : 'spec-only',
    ],
    documentationSummary: spec.documentationSummary,
    hasExecutableRuntime: spec.hasExecutableRuntime,
    devStatus: spec.devStatus,
    checksum: spec.checksum,
    requiresApprovalOnInstall: Boolean(spec.requiresApprovalOnInstall),
    migratedFrom: FRAMEWORK_PACKAGES_MIGRATION_SOURCE,
    updatedAt: spec.updatedAt,
  }))
);

export const FRAMEWORK_PACKAGES_CATALOG: readonly InertFrameworkPackageSpec[] = Object.freeze([
  ...WORKSPACE_FRAMEWORK_PACKAGES,
  ...MIGRATED_150_FRAMEWORK_PACKAGES,
]);

export const FRAMEWORK_PACKAGES_BY_ID: ReadonlyMap<string, InertFrameworkPackageSpec> = new Map(
  FRAMEWORK_PACKAGES_CATALOG.map((pkg) => [pkg.id, pkg])
);

export function getFrameworkPackageCategories(): Array<{ id: string; label: string; count: number }> {
  const counts = new Map<string, { label: string; count: number }>();
  for (const pkg of FRAMEWORK_PACKAGES_CATALOG) {
    const existing = counts.get(pkg.category);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(pkg.category, { label: pkg.categoryLabel, count: 1 });
    }
  }
  return Array.from(counts.entries())
    .map(([id, meta]) => ({ id, label: meta.label, count: meta.count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function getPackageLifecycleLabel(stage: PackageLifecycleStage): string {
  switch (stage) {
    case 'DISCOVERED':
      return 'Catalog Only';
    case 'REPOSITORY_ADDED':
      return 'Repository Added';
    case 'AVAILABLE':
      return 'Available';
    case 'DOWNLOADED':
      return 'Downloaded';
    case 'INSTALLED_DISABLED':
      return 'Installed (Disabled)';
    case 'ENABLED':
      return 'Enabled';
    case 'DISABLED':
      return 'Disabled';
    case 'UPDATE_AVAILABLE':
      return 'Update Available';
    case 'UNINSTALLED':
      return 'Uninstalled';
    case 'FAILED':
      return 'Failed';
  }
}

export function verifyFrameworkCatalogMigration(): {
  sourceCount: number;
  migratedCount: number;
  workspaceCount: number;
  uniqueIds: boolean;
  missingIds: string[];
  allTaggedFrameworkPackage: boolean;
} {
  const sourceIds = PACKAGES_150_CATALOG.map((p) => p.id);
  const migratedIds = MIGRATED_150_FRAMEWORK_PACKAGES.map((p) => p.id);
  const migratedSet = new Set(migratedIds);
  const missingIds = sourceIds.filter((id) => !migratedSet.has(id));
  const allIds = FRAMEWORK_PACKAGES_CATALOG.map((p) => p.id);
  return {
    sourceCount: sourceIds.length,
    migratedCount: migratedIds.length,
    workspaceCount: WORKSPACE_FRAMEWORK_PACKAGES.length,
    uniqueIds: new Set(allIds).size === allIds.length,
    missingIds,
    allTaggedFrameworkPackage: FRAMEWORK_PACKAGES_CATALOG.every((p) =>
      p.tags.includes(FRAMEWORK_PACKAGE_CATALOG_TAG)
    ),
  };
}

export { WORKSPACE_FRAMEWORK_PACKAGES };
