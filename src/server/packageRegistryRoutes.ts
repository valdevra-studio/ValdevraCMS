/**
 * Valdevra Studio — Account-Owned Closed Package Repository, Internal npm-Compatible
 * Registry, and Isolated Project Package Manager.
 *
 * Security & Isolation Guarantees:
 * - Zero automatic execution: Catalog metadata and uploaded tarballs never execute code.
 * - Strict 401-before-404 authentication via verified Studio session tokens or
 *   revokable, project-scoped `vdrpkg_` registry tokens (stored strictly as SHA-256 hashes).
 * - Absolute filesystem containment: every artifact and project storage path is verified
 *   via `path.resolve` prefix checks inside the designated data directory.
 * - Immutable published versions (409 Conflict on overwrite).
 * - Offline/internal-only mode enabled by default: missing dependencies fail explicitly
 *   with zero silent external registry fallback.
 * - Installed packages ALWAYS default to `INSTALLED_DISABLED`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import type { ProjectPermission } from '../../packages/cms/projects/src/index.ts';
import {
  DISALLOWED_FIRST_PARTY_SCOPES,
  FRAMEWORK_PACKAGES_MIGRATION_SOURCE,
  FRAMEWORK_PACKAGES_MIGRATION_VERSION,
  MIGRATED_150_FRAMEWORK_PACKAGES,
  VALDEVRA_CMS_ALIAS_PLAN,
  VALDEVRA_ORGANIZATION_NAME,
  VALDEVRA_ORGANIZATION_SCOPE,
  WORKSPACE_FRAMEWORK_PACKAGES,
  validatePackageOrganizationScope,
  type PackageLifecycleStage,
  type PackageVisibility,
} from '../catalog/frameworkPackagesCatalog.ts';
import {
  encryptVaultSecret,
  isConfigVaultMasterKeyConfigured,
  type EncryptedVaultEnvelope,
} from './configVaultCrypto.ts';
import {
  MAX_TARBALL_COMPRESSED_BYTES,
  buildNpmTarball,
  computeTarballIntegrity,
  extractNpmTarballSafely,
  inspectNpmTarball,
  isValidNpmPackageName,
  sanitizePackageKey,
} from './packageTarball.ts';
import type { StudioAuthService } from './studioAuth.ts';
import { isBlockedProbeAddress } from './tlsProbe.ts';

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const SAFE_TAG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DEFAULT_DATA_DIR = path.resolve(process.cwd(), '.valdevra-data');

function isSafeDistTag(tag: string): boolean {
  return SAFE_TAG_RE.test(tag) && !FORBIDDEN_KEYS.has(tag);
}

function hasUnsafeKey(value: unknown, depth = 0): boolean {
  if (depth > 16 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeKey(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasUnsafeKey((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'utf8');
  const b = Buffer.from(bHex, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export type AccountPackageScopeFilter =
  | 'all'
  | 'my'
  | 'published'
  | 'private'
  | 'framework'
  | 'imported';

export interface AccountPackageVersionRecord {
  version: string;
  description: string;
  license: string;
  main?: string;
  module?: string;
  types?: string;
  dependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
  optionalDependencies: Record<string, string>;
  scripts: Record<string, string>;
  lifecycleScripts: string[];
  integrity: string; // sha512-...
  shasum: string; // sha1 hex
  sha256: string; // sha256 hex
  sizeBytes: number;
  artifactFile: string; // relative inside artifactsDir
  provenance: {
    publisher: string;
    actorId: string;
    source: 'upload' | 'publish' | 'npm-cli' | 'import' | 'seed';
    originalSource?: string;
    uploadedAt: string;
  };
  fileCount: number;
  deprecated?: string;
  publishedAt: string;
}

export interface AccountPackageRecord {
  name: string;
  key: string;
  organization: string;
  scope: string | null;
  isFirstParty: boolean;
  description: string;
  category: string;
  visibility: PackageVisibility;
  origin: 'account-owned' | 'framework' | 'imported';
  ownerId: string;
  tags: string[];
  license: string;
  distTags: Record<string, string>;
  versions: Record<string, AccountPackageVersionRecord>;
  downloadsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RegistryAccessTokenRecord {
  id: string;
  label: string;
  tokenHash: string;
  projectId: string | null; // null = account-wide (superadmin only)
  scopes: Array<'read' | 'publish'>;
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export interface ProjectRepositoryRecord {
  id: string;
  projectId: string;
  name: string;
  registryUrl: string;
  scopes: string[];
  authMode: 'none' | 'project-token' | 'bearer-secret';
  tokenRefId?: string;
  encryptedCredential?: EncryptedVaultEnvelope;
  credentialConfigured: boolean;
  status: 'active' | 'disabled';
  lastSyncedAt: string | null;
  discoveredCount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectPackageRollbackSnapshot {
  version: string;
  integrity: string;
  previousState: PackageLifecycleStage;
  savedAt: string;
  reason: string;
}

export interface ProjectInstalledPackageRecord {
  name: string;
  key: string;
  repositoryId: string;
  version: string;
  integrity: string;
  state: PackageLifecycleStage;
  enabled: boolean;
  downloadedAt: string | null;
  installedAt: string | null;
  enabledAt: string | null;
  disabledAt: string | null;
  lifecycleScriptsDetected: string[];
  lifecycleScriptsExecuted: boolean;
  dependencies: Record<string, string>;
  rollbackSnapshots: ProjectPackageRollbackSnapshot[];
  lastError: string | null;
  updatedAt: string;
}

export interface ProjectPackageHistoryEvent {
  id: string;
  projectId: string;
  packageName: string;
  action:
    | 'repo-added'
    | 'repo-removed'
    | 'repo-synced'
    | 'download'
    | 'install'
    | 'enable'
    | 'disable'
    | 'update'
    | 'rollback'
    | 'uninstall'
    | 'error';
  fromVersion?: string | null;
  toVersion?: string | null;
  outcome: 'succeeded' | 'failed' | 'denied';
  actorId: string;
  detail: string;
  timestamp: string;
}

export interface PackageAuditEntry {
  id: string;
  scope: 'account' | 'npm' | 'project' | 'migration';
  projectId?: string;
  actorId: string;
  action: string;
  target: string;
  outcome: 'allowed' | 'denied' | 'failed';
  detail: string;
  timestamp: string;
}

interface MigrationState {
  status: 'applied' | 'rolled-back';
  source: string;
  version: string;
  migratedCount: number;
  workspaceCount: number;
  migratedIds: string[];
  appliedAt: string;
  rolledBackAt: string | null;
}

interface PersistedRegistryState {
  version: 1;
  settings: {
    offlineMode: boolean;
    allowExternalImport: boolean;
    disableUntrustedLifecycleScripts: boolean;
    requireProjectAuthForNpm: boolean;
  };
  migration: MigrationState;
  packages: Record<string, AccountPackageRecord>;
  tokens: RegistryAccessTokenRecord[];
  repositories: Record<string, ProjectRepositoryRecord[]>;
  projectPackages: Record<string, Record<string, ProjectInstalledPackageRecord>>;
  projectHistory: Record<string, ProjectPackageHistoryEvent[]>;
  audit: PackageAuditEntry[];
}

export interface PackageRegistryRoutesOptions {
  authService?: StudioAuthService;
  projectExists: (projectId: string) => boolean;
  authorizeProjectPermission: (
    req: Request,
    res: Response,
    projectId: string,
    permission: ProjectPermission
  ) => { ok: true; actorId: string } | { ok: false };
  /** Base data directory for registry & project package storage. Use os.tmpdir() in tests. */
  dataDir?: string;
  /** Disable persistence writes for read-only tests if needed. */
  persist?: boolean;
  /** Optional custom fetch function for external import testing. */
  fetchFn?: typeof fetch;
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function safeId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return SAFE_ID_RE.test(trimmed) ? trimmed : null;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

function assertContained(rootDir: string, candidatePath: string): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedCandidate = path.resolve(candidatePath);
  if (
    resolvedCandidate !== resolvedRoot &&
    !resolvedCandidate.startsWith(resolvedRoot + path.sep)
  ) {
    throw new Error('Filesystem path escape rejected.');
  }
  return resolvedCandidate;
}

function assertSafeExternalHttpsUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'External registry URL is invalid.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'External registry URL must use https://.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded credentials are not allowed in external registry URLs.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, error: 'Private or local registry hostnames are blocked.' };
  }
  if (net.isIP(host) !== 0 && isBlockedProbeAddress(host)) {
    return { ok: false, error: 'Private, loopback, or link-local registry IP addresses are blocked.' };
  }
  return { ok: true, url: parsed };
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  const match = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  return match ? match[1]! : null;
}

function stripVersionRangePrefix(range: string): string {
  return range.trim().replace(/^[\^~>=<\s]+/, '').split(/\s+/)[0] || range.trim();
}

function sanitizeRepoResponse(repo: ProjectRepositoryRecord): Omit<ProjectRepositoryRecord, 'encryptedCredential'> {
  const { encryptedCredential: _omit, ...safe } = repo;
  return safe;
}

function sanitizeTokenResponse(tok: RegistryAccessTokenRecord): Omit<RegistryAccessTokenRecord, 'tokenHash'> {
  const { tokenHash: _omit, ...safe } = tok;
  return safe;
}

function buildInitialMigrationState(): MigrationState {
  return {
    status: 'applied',
    source: FRAMEWORK_PACKAGES_MIGRATION_SOURCE,
    version: FRAMEWORK_PACKAGES_MIGRATION_VERSION,
    migratedCount: MIGRATED_150_FRAMEWORK_PACKAGES.length,
    workspaceCount: WORKSPACE_FRAMEWORK_PACKAGES.length,
    migratedIds: MIGRATED_150_FRAMEWORK_PACKAGES.map((p) => p.id),
    appliedAt: new Date().toISOString(),
    rolledBackAt: null,
  };
}

function createInitialState(): PersistedRegistryState {
  return {
    version: 1,
    settings: {
      offlineMode: true, // Strictly closed/internal by default
      allowExternalImport: false,
      disableUntrustedLifecycleScripts: true,
      requireProjectAuthForNpm: true,
    },
    migration: buildInitialMigrationState(),
    packages: {},
    tokens: [],
    repositories: {},
    projectPackages: {},
    projectHistory: {},
    audit: [
      {
        id: makeId('aud'),
        scope: 'migration',
        actorId: 'system',
        action: 'catalog-migration-applied',
        target: FRAMEWORK_PACKAGES_MIGRATION_SOURCE,
        outcome: 'allowed',
        detail: `Projected ${MIGRATED_150_FRAMEWORK_PACKAGES.length} framework package specs + ${WORKSPACE_FRAMEWORK_PACKAGES.length} workspace packages as inert Catalog metadata. Zero Studio runtime impact.`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

export function mountPackageRegistryRoutes(
  app: Express,
  options: PackageRegistryRoutesOptions
) {
  const baseDataDir = path.resolve(options.dataDir ?? DEFAULT_DATA_DIR);
  const registryDir = path.join(baseDataDir, 'package-registry');
  const artifactsDir = path.join(registryDir, 'artifacts');
  const projectsDataDir = path.join(baseDataDir, 'projects');
  const statePath = path.join(registryDir, 'state.json');
  const persistEnabled = options.persist !== false;

  fs.mkdirSync(artifactsDir, { recursive: true });
  fs.mkdirSync(projectsDataDir, { recursive: true });

  let state: PersistedRegistryState = createInitialState();

  const loadState = () => {
    if (!persistEnabled || !fs.existsSync(statePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Partial<PersistedRegistryState>;
      if (raw && typeof raw === 'object' && raw.version === 1) {
        state = {
          version: 1,
          settings: {
            offlineMode: raw.settings?.offlineMode ?? true,
            allowExternalImport: raw.settings?.allowExternalImport ?? false,
            disableUntrustedLifecycleScripts:
              raw.settings?.disableUntrustedLifecycleScripts ?? true,
            requireProjectAuthForNpm: raw.settings?.requireProjectAuthForNpm ?? true,
          },
          migration: raw.migration ?? buildInitialMigrationState(),
          packages: raw.packages && typeof raw.packages === 'object' ? raw.packages : {},
          tokens: Array.isArray(raw.tokens) ? raw.tokens : [],
          repositories:
            raw.repositories && typeof raw.repositories === 'object' ? raw.repositories : {},
          projectPackages:
            raw.projectPackages && typeof raw.projectPackages === 'object'
              ? raw.projectPackages
              : {},
          projectHistory:
            raw.projectHistory && typeof raw.projectHistory === 'object' ? raw.projectHistory : {},
          audit: Array.isArray(raw.audit) ? raw.audit : [],
        };
      }
    } catch (err) {
      options.logger?.warn('Failed to parse persisted package registry state; using fresh state.', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const persistNow = () => {
    if (!persistEnabled) return;
    if (state.audit.length > 500) {
      state.audit = state.audit.slice(0, 500);
    }
    writeJsonAtomic(statePath, state);
  };

  const pushAudit = (entry: Omit<PackageAuditEntry, 'id' | 'timestamp'>) => {
    state.audit.unshift({
      ...entry,
      id: makeId('aud'),
      timestamp: new Date().toISOString(),
    });
  };

  const pushProjectHistory = (
    projectId: string,
    event: Omit<ProjectPackageHistoryEvent, 'id' | 'projectId' | 'timestamp'>
  ) => {
    const list = state.projectHistory[projectId] ?? [];
    list.unshift({
      ...event,
      id: makeId('ph'),
      projectId,
      timestamp: new Date().toISOString(),
    });
    state.projectHistory[projectId] = list.slice(0, 200);
  };

  loadState();

  const resolveProjectPackagesRoot = (projectId: string): string => {
    const safeProj = safeId(projectId);
    if (!safeProj) {
      throw new Error(`Invalid project identifier: "${projectId}".`);
    }
    return assertContained(projectsDataDir, path.join(projectsDataDir, safeProj, 'packages'));
  };

  const resolveArtifactPath = (artifactRel: string): string => {
    return assertContained(artifactsDir, path.join(artifactsDir, artifactRel));
  };

  const getPackageByNameOrKey = (nameOrKey: string): AccountPackageRecord | null => {
    const trimmed = nameOrKey.trim();
    if (state.packages[trimmed]) return state.packages[trimmed]!;
    const key = sanitizePackageKey(trimmed);
    for (const pkg of Object.values(state.packages)) {
      if (pkg.key === key || pkg.name === trimmed) return pkg;
    }
    return null;
  };

  const resolveBestVersion = (
    pkg: AccountPackageRecord,
    requestedRange?: string
  ): AccountPackageVersionRecord | null => {
    const versions = Object.values(pkg.versions);
    if (versions.length === 0) return null;
    if (!requestedRange || requestedRange === 'latest' || requestedRange === '*') {
      const latestTag = pkg.distTags.latest;
      if (latestTag && pkg.versions[latestTag]) return pkg.versions[latestTag]!;
      return versions[versions.length - 1]!;
    }
    if (pkg.distTags[requestedRange] && pkg.versions[pkg.distTags[requestedRange]!]) {
      return pkg.versions[pkg.distTags[requestedRange]!]!;
    }
    if (pkg.versions[requestedRange]) {
      return pkg.versions[requestedRange]!;
    }
    const stripped = stripVersionRangePrefix(requestedRange);
    if (pkg.versions[stripped]) {
      return pkg.versions[stripped]!;
    }
    return null;
  };

  const computeDependencyClosure = (
    pkgName: string,
    requestedVersion?: string,
    canReadPrivate: (pkg: AccountPackageRecord) => boolean = () => true
  ): {
    ok: boolean;
    root: string;
    resolved: Array<{
      name: string;
      version: string;
      integrity: string;
      artifactPresent: boolean;
      relation: 'root' | 'direct' | 'transitive' | 'peer' | 'optional';
    }>;
    missing: Array<{ parent: string; dependency: string; range: string; optional: boolean }>;
    circular: string[][];
    offlineReady: boolean;
  } => {
    const resolvedMap = new Map<
      string,
      {
        name: string;
        version: string;
        integrity: string;
        artifactPresent: boolean;
        relation: 'root' | 'direct' | 'transitive' | 'peer' | 'optional';
      }
    >();
    const missing: Array<{ parent: string; dependency: string; range: string; optional: boolean }> = [];
    const circular: string[][] = [];
    const visiting = new Set<string>();
    const stack: string[] = [];

    const visit = (
      name: string,
      range: string | undefined,
      relation: 'root' | 'direct' | 'transitive' | 'peer' | 'optional',
      parent: string
    ) => {
      if (visiting.has(name)) {
        const idx = stack.indexOf(name);
        circular.push([...stack.slice(idx), name]);
        return;
      }
      const pkg = getPackageByNameOrKey(name);
      const allowed = !pkg || pkg.visibility !== 'private' || canReadPrivate(pkg);
      const ver = pkg && allowed ? resolveBestVersion(pkg, range) : null;
      if (!pkg || !allowed || !ver) {
        missing.push({
          parent,
          dependency: name,
          range: range ?? 'latest',
          optional: relation === 'optional',
        });
        return;
      }
      const artifactPath = resolveArtifactPath(ver.artifactFile);
      const artifactPresent = fs.existsSync(artifactPath);
      if (!resolvedMap.has(name)) {
        resolvedMap.set(name, {
          name: pkg.name,
          version: ver.version,
          integrity: ver.integrity,
          artifactPresent,
          relation,
        });
      }
      if (!artifactPresent) {
        missing.push({
          parent,
          dependency: pkg.name,
          range: ver.version,
          optional: relation === 'optional',
        });
      }

      visiting.add(name);
      stack.push(name);
      const nextRel = relation === 'root' ? 'direct' : 'transitive';
      for (const [dep, depRange] of Object.entries(ver.dependencies)) {
        visit(dep, depRange, nextRel, `${pkg.name}@${ver.version}`);
      }
      for (const [dep, depRange] of Object.entries(ver.peerDependencies)) {
        visit(dep, depRange, 'peer', `${pkg.name}@${ver.version}`);
      }
      for (const [dep, depRange] of Object.entries(ver.optionalDependencies)) {
        if (getPackageByNameOrKey(dep)) {
          visit(dep, depRange, 'optional', `${pkg.name}@${ver.version}`);
        }
      }
      stack.pop();
      visiting.delete(name);
    };

    visit(pkgName, requestedVersion, 'root', 'root');
    const requiredMissing = missing.filter((m) => !m.optional);
    const ok = requiredMissing.length === 0 && circular.length === 0;
    return {
      ok,
      root: requestedVersion ? `${pkgName}@${requestedVersion}` : pkgName,
      resolved: Array.from(resolvedMap.values()),
      missing,
      circular,
      offlineReady: ok,
    };
  };

  const syncProjectManifestFiles = (projectId: string, registryBaseUrl: string) => {
    const projRoot = resolveProjectPackagesRoot(projectId);
    fs.mkdirSync(projRoot, { recursive: true });
    const records = Object.values(state.projectPackages[projectId] ?? {}).filter(
      (r) => r.state !== 'UNINSTALLED' && r.state !== 'REPOSITORY_ADDED' && r.state !== 'AVAILABLE'
    );

    const dependencies: Record<string, string> = {};
    const lockPackages: Record<string, Record<string, unknown>> = {
      '': {
        name: `valdevra-project-${projectId}`,
        version: '1.0.0',
        dependencies,
      },
    };

    for (const rec of records) {
      if (rec.installedAt) {
        dependencies[rec.name] = rec.version;
        lockPackages[`node_modules/${rec.name}`] = {
          version: rec.version,
          integrity: rec.integrity,
          resolved: `${registryBaseUrl}/${rec.name}/-/${rec.name.split('/').pop()}-${rec.version}.tgz`,
          dependencies: rec.dependencies,
          valdevraState: rec.state,
          valdevraEnabled: rec.enabled,
          valdevraLifecycleScriptsExecuted: false,
        };
      }
    }

    const pkgJson = {
      name: `valdevra-project-${projectId}`,
      private: true,
      version: '1.0.0',
      valdevraIsolation: {
        projectId,
        offlineMode: state.settings.offlineMode,
        untrustedLifecycleScriptsDisabled: true,
      },
      dependencies,
    };
    const lockJson = {
      name: `valdevra-project-${projectId}`,
      lockfileVersion: 3,
      requires: true,
      packages: lockPackages,
    };

    const repos = (state.repositories[projectId] ?? []).filter((r) => r.status === 'active');
    const npmrcLines: string[] = [
      `# Project-scoped npm configuration for ${projectId}`,
      `# Generated by Valdevra Studio — NEVER contains raw secret tokens.`,
      `ignore-scripts=${state.settings.disableUntrustedLifecycleScripts ? 'true' : 'false'}`,
      `prefer-offline=true`,
    ];
    if (state.settings.offlineMode) {
      npmrcLines.push('offline=true');
    }
    const configuredScopes = new Set<string>();
    for (const repo of repos) {
      for (const scope of repo.scopes) {
        const cleanScope = scope.startsWith('@') ? scope : `@${scope}`;
        if (configuredScopes.has(cleanScope)) continue;
        configuredScopes.add(cleanScope);
        npmrcLines.push(`${cleanScope}:registry=${repo.registryUrl.replace(/\/+$/, '')}/`);
      }
    }
    if (!configuredScopes.has('@valdevra')) {
      npmrcLines.push(`@valdevra:registry=${registryBaseUrl.replace(/\/+$/, '')}/`);
    }
    npmrcLines.push(
      `//${registryBaseUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/:_authToken=\${VALDEVRA_PKG_TOKEN}`
    );

    writeJsonAtomic(path.join(projRoot, 'package.json'), pkgJson);
    writeJsonAtomic(path.join(projRoot, 'package-lock.json'), lockJson);
    fs.writeFileSync(path.join(projRoot, '.npmrc'), `${npmrcLines.join('\n')}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
  };

  const getRegistryBaseUrl = (req: Request): string => {
    const host = req.get('host') || 'localhost:3000';
    const proto = req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${host}/api/studio/npm`;
  };

  // --- Auth Helpers ---
  const requireSuperAdmin = (req: Request, res: Response): { actorId: string } | null => {
    if (!options.authService) {
      res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Studio authentication service is required.' });
      return null;
    }
    const actor = options.authService.resolveRequestActor(req);
    if (!actor) {
      res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Studio authentication required.' });
      return null;
    }
    if (!actor.isSuperAdmin) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Only Studio account owners / superadmins can perform this action.' });
      return null;
    }
    return { actorId: actor.id };
  };

  const requireAuthenticatedUser = (
    req: Request,
    res: Response
  ): { actorId: string; isSuperAdmin: boolean } | null => {
    if (!options.authService) {
      res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Studio authentication service is required.' });
      return null;
    }
    const actor = options.authService.resolveRequestActor(req);
    if (!actor) {
      res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Studio authentication required.' });
      return null;
    }
    return { actorId: actor.id, isSuperAdmin: actor.isSuperAdmin };
  };

  const resolveNpmActor = (
    req: Request,
    requiredScope: 'read' | 'publish'
  ):
    | { ok: true; actorId: string; isSuperAdmin: boolean; projectId: string | null; tokenId?: string }
    | { ok: false; status: number; code: string; error: string } => {
    const bearer = extractBearerToken(req);
    if (bearer && bearer.startsWith('vdrpkg_')) {
      const digest = hashToken(bearer);
      const tok = state.tokens.find((t) => timingSafeHexEqual(t.tokenHash, digest));
      if (!tok || tok.revokedAt) {
        return { ok: false, status: 401, code: 'TOKEN_INVALID', error: 'Package registry token is invalid or revoked.' };
      }
      if (tok.expiresAt && new Date(tok.expiresAt).getTime() <= Date.now()) {
        return { ok: false, status: 401, code: 'TOKEN_EXPIRED', error: 'Package registry token has expired.' };
      }
      if (!tok.scopes.includes(requiredScope)) {
        return { ok: false, status: 403, code: 'INSUFFICIENT_SCOPE', error: `Token lacks required "${requiredScope}" scope.` };
      }
      tok.lastUsedAt = new Date().toISOString();
      return {
        ok: true,
        actorId: `token:${tok.id}`,
        isSuperAdmin: tok.projectId === null && tok.scopes.includes('publish'),
        projectId: tok.projectId,
        tokenId: tok.id,
      };
    }

    if (options.authService) {
      const actor = options.authService.resolveRequestActor(req);
      if (!actor) {
        return { ok: false, status: 401, code: 'AUTH_REQUIRED', error: 'Authentication required for internal npm registry.' };
      }
      if (requiredScope === 'publish' && !actor.isSuperAdmin) {
        return { ok: false, status: 403, code: 'FORBIDDEN', error: 'Only account owners can publish packages.' };
      }
      return {
        ok: true,
        actorId: actor.id,
        isSuperAdmin: actor.isSuperAdmin,
        projectId: null,
      };
    }

    return { ok: false, status: 401, code: 'AUTH_REQUIRED', error: 'Authentication required.' };
  };

  const storeVersionFromTarball = (params: {
    tgzBuffer: Buffer;
    actorId: string;
    source: 'upload' | 'publish' | 'npm-cli' | 'import' | 'seed';
    visibility?: PackageVisibility;
    origin?: 'account-owned' | 'framework' | 'imported';
    category?: string;
    distTag?: string;
    originalSource?: string;
    expectedPackageName?: string;
  }): { ok: true; pkg: AccountPackageRecord; version: AccountPackageVersionRecord } | { ok: false; status: number; code: string; error: string } => {
    let inspected;
    try {
      inspected = inspectNpmTarball(params.tgzBuffer);
    } catch (err) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_ARCHIVE',
        error: err instanceof Error ? err.message : 'Invalid npm .tgz archive.',
      };
    }

    const { manifest, integrity, fileCount } = inspected;
    if (params.expectedPackageName && manifest.name !== params.expectedPackageName) {
      return {
        ok: false,
        status: 400,
        code: 'PACKAGE_NAME_MISMATCH',
        error: `Tarball package.json name "${manifest.name}" does not match target package "${params.expectedPackageName}".`,
      };
    }
    const requestedOrigin =
      params.origin ?? (manifest.name.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`) ? 'framework' : 'account-owned');
    const orgCheck = validatePackageOrganizationScope(manifest.name, requestedOrigin);
    if (!orgCheck.ok) {
      return {
        ok: false,
        status: orgCheck.status,
        code: orgCheck.code,
        error: orgCheck.error,
      };
    }

    const key = sanitizePackageKey(manifest.name);
    const existingPkg = state.packages[manifest.name];

    // STRICT IMMUTABILITY: published versions can never be overwritten
    if (existingPkg && existingPkg.versions[manifest.version]) {
      return {
        ok: false,
        status: 409,
        code: 'VERSION_IMMUTABLE',
        error: `Version "${manifest.name}@${manifest.version}" is already published and immutable.`,
      };
    }

    const relArtifact = path.posix.join(key, `${manifest.version}.tgz`);
    const absArtifact = resolveArtifactPath(relArtifact);
    fs.mkdirSync(path.dirname(absArtifact), { recursive: true });
    const tmpArtifact = `${absArtifact}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpArtifact, params.tgzBuffer, { mode: 0o600 });
    fs.renameSync(tmpArtifact, absArtifact);

    const now = new Date().toISOString();
    const versionRec: AccountPackageVersionRecord = {
      version: manifest.version,
      description: manifest.description,
      license: manifest.license,
      main: manifest.main,
      module: manifest.module,
      types: manifest.types,
      dependencies: manifest.dependencies,
      peerDependencies: manifest.peerDependencies,
      optionalDependencies: manifest.optionalDependencies,
      scripts: manifest.scripts,
      lifecycleScripts: manifest.lifecycleScripts,
      integrity: integrity.integrity,
      shasum: integrity.shasum,
      sha256: integrity.sha256,
      sizeBytes: integrity.sizeBytes,
      artifactFile: relArtifact,
      provenance: {
        publisher: params.actorId,
        actorId: params.actorId,
        source: params.source,
        originalSource: params.originalSource,
        uploadedAt: now,
      },
      fileCount,
      publishedAt: now,
    };

    const distTag = params.distTag && isSafeDistTag(params.distTag) ? params.distTag : 'latest';
    const pkgRec: AccountPackageRecord = existingPkg
      ? {
          ...existingPkg,
          description: manifest.description || existingPkg.description,
          license: manifest.license || existingPkg.license,
          distTags: { ...existingPkg.distTags, [distTag]: manifest.version },
          versions: { ...existingPkg.versions, [manifest.version]: versionRec },
          updatedAt: now,
        }
      : {
          name: manifest.name,
          key,
          organization: orgCheck.organization,
          scope: orgCheck.scope,
          isFirstParty: orgCheck.isFirstParty,
          description: manifest.description || `Valdevra account package ${manifest.name}`,
          category: params.category || (orgCheck.isFirstParty ? 'framework' : 'account'),
          visibility: params.visibility ?? 'private',
          origin: requestedOrigin,
          ownerId: params.actorId,
          tags: Array.from(
            new Set([
              'framework-package',
              ...(orgCheck.isFirstParty ? [VALDEVRA_ORGANIZATION_SCOPE] : []),
              ...manifest.keywords.slice(0, 8),
            ])
          ),
          license: manifest.license,
          distTags: { [distTag]: manifest.version },
          versions: { [manifest.version]: versionRec },
          downloadsCount: 0,
          createdAt: now,
          updatedAt: now,
        };

    state.packages[manifest.name] = pkgRec;
    persistNow();
    return { ok: true, pkg: pkgRec, version: versionRec };
  };

  const jsonBody = express.json({ limit: '16mb' });

  // =========================================================================
  // 1. ACCOUNT-OWNED PACKAGE REPOSITORY API (/api/studio/packages/*)
  // =========================================================================

  app.get('/api/studio/packages/organization', (req: Request, res: Response) => {
    if (!requireAuthenticatedUser(req, res)) return;
    res.json({
      organization: VALDEVRA_ORGANIZATION_NAME,
      scope: VALDEVRA_ORGANIZATION_SCOPE,
      disallowedFirstPartyScopes: DISALLOWED_FIRST_PARTY_SCOPES,
      canonicalWorkspaceCount: WORKSPACE_FRAMEWORK_PACKAGES.filter((p) => p.aliasStatus === 'canonical').length,
      migratedSpecCount: MIGRATED_150_FRAMEWORK_PACKAGES.length,
      compatibilityAliasCount: VALDEVRA_CMS_ALIAS_PLAN.length,
      aliases: VALDEVRA_CMS_ALIAS_PLAN,
    });
  });

  app.get('/api/studio/packages/settings', (req: Request, res: Response) => {
    if (!requireAuthenticatedUser(req, res)) return;
    res.json({
      settings: state.settings,
      organization: VALDEVRA_ORGANIZATION_NAME,
      scope: VALDEVRA_ORGANIZATION_SCOPE,
      masterKeyConfigured: isConfigVaultMasterKeyConfigured(),
      internalRegistryUrl: getRegistryBaseUrl(req),
      migration: {
        status: state.migration.status,
        migratedCount: state.migration.migratedCount,
        workspaceCount: state.migration.workspaceCount,
      },
    });
  });

  app.put('/api/studio/packages/settings', jsonBody, (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.offlineMode === 'boolean') state.settings.offlineMode = body.offlineMode;
    if (typeof body.allowExternalImport === 'boolean') {
      state.settings.allowExternalImport = body.allowExternalImport;
    }
    if (typeof body.disableUntrustedLifecycleScripts === 'boolean') {
      state.settings.disableUntrustedLifecycleScripts = body.disableUntrustedLifecycleScripts;
    }
    if (typeof body.requireProjectAuthForNpm === 'boolean') {
      state.settings.requireProjectAuthForNpm = body.requireProjectAuthForNpm;
    }
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'update-settings',
      target: 'package-registry',
      outcome: 'allowed',
      detail: `offlineMode=${state.settings.offlineMode}, allowExternalImport=${state.settings.allowExternalImport}, disableLifecycleScripts=${state.settings.disableUntrustedLifecycleScripts}`,
    });
    persistNow();
    res.json({ settings: state.settings });
  });

  app.get('/api/studio/packages/account', (req: Request, res: Response) => {
    const actor = requireAuthenticatedUser(req, res);
    if (!actor) return;
    const filter = (typeof req.query.filter === 'string' ? req.query.filter : 'all') as AccountPackageScopeFilter;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const list = Object.values(state.packages).filter((pkg) => {
      if (!actor.isSuperAdmin && pkg.visibility === 'private') return false;
      if (filter === 'published' && pkg.visibility !== 'published') return false;
      if (filter === 'private' && pkg.visibility !== 'private') return false;
      if (filter === 'framework' && pkg.origin !== 'framework') return false;
      if (filter === 'imported' && pkg.origin !== 'imported') return false;
      if (filter === 'my' && pkg.ownerId !== actor.actorId) return false;
      if (q) {
        return (
          pkg.name.toLowerCase().includes(q) ||
          pkg.description.toLowerCase().includes(q) ||
          pkg.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
    const visiblePackages = Object.values(state.packages).filter(
      (pkg) => actor.isSuperAdmin || pkg.visibility !== 'private'
    );
    let totalVersions = 0;
    let totalBytes = 0;
    let officialCount = 0;
    let importedCount = 0;
    let deprecatedVersions = 0;
    let totalDownloads = 0;
    for (const pkg of visiblePackages) {
      if (pkg.isFirstParty) officialCount += 1;
      if (pkg.origin === 'imported') importedCount += 1;
      totalDownloads += pkg.downloadsCount;
      for (const ver of Object.values(pkg.versions)) {
        totalVersions += 1;
        totalBytes += ver.sizeBytes;
        if (ver.deprecated) deprecatedVersions += 1;
      }
    }
    res.json({
      packages: list,
      total: list.length,
      stats: {
        totalPackages: visiblePackages.length,
        totalVersions,
        totalBytes,
        officialCount,
        importedCount,
        deprecatedVersions,
        totalDownloads,
      },
      settings: state.settings,
      internalRegistryUrl: getRegistryBaseUrl(req),
    });
  });

  app.post('/api/studio/packages/account/upload', jsonBody, (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const visibilityRaw = typeof body.visibility === 'string' ? body.visibility : 'private';
    const visibility: PackageVisibility =
      visibilityRaw === 'published' || visibilityRaw === 'internal' ? visibilityRaw : 'private';
    const originRaw = typeof body.origin === 'string' ? body.origin : 'account-owned';
    const origin: 'account-owned' | 'framework' | 'imported' =
      originRaw === 'framework' || originRaw === 'imported' ? originRaw : 'account-owned';
    const distTag = typeof body.distTag === 'string' ? body.distTag.trim() : 'latest';

    let tgzBuffer: Buffer;
    if (typeof body.tarballBase64 === 'string' && body.tarballBase64.trim()) {
      tgzBuffer = Buffer.from(body.tarballBase64.trim(), 'base64');
    } else if (body.manifest && typeof body.manifest === 'object' && !Array.isArray(body.manifest)) {
      const m = body.manifest as Record<string, unknown>;
      const files: Record<string, string> = {
        'package.json': JSON.stringify(m, null, 2),
      };
      if (typeof body.entryCode === 'string') {
        const mainFile = typeof m.main === 'string' ? m.main.replace(/^\.\//, '') : 'index.js';
        files[mainFile] = body.entryCode;
      } else {
        files['index.js'] = `export const packageName = ${JSON.stringify(String(m.name ?? ''))};\n`;
      }
      if (typeof body.readme === 'string') {
        files['README.md'] = body.readme;
      }
      try {
        tgzBuffer = buildNpmTarball(files);
      } catch (err) {
        res.status(400).json({ code: 'INVALID_ARCHIVE', error: err instanceof Error ? err.message : 'Failed to build package archive.' });
        return;
      }
    } else {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Provide either tarballBase64 (.tgz) or manifest object.' });
      return;
    }

    const stored = storeVersionFromTarball({
      tgzBuffer,
      actorId: admin.actorId,
      source: typeof body.tarballBase64 === 'string' ? 'upload' : 'publish',
      visibility,
      origin,
      category: typeof body.category === 'string' ? body.category.slice(0, 64) : undefined,
      distTag,
      originalSource: typeof body.originalSource === 'string' ? body.originalSource.slice(0, 300) : undefined,
    });
    if (!stored.ok) {
      pushAudit({
        scope: 'account',
        actorId: admin.actorId,
        action: 'upload-package',
        target: 'unknown',
        outcome: 'failed',
        detail: stored.error,
      });
      persistNow();
      res.status(stored.status).json({ code: stored.code, error: stored.error });
      return;
    }
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'upload-package',
      target: `${stored.pkg.name}@${stored.version.version}`,
      outcome: 'allowed',
      detail: `visibility=${stored.pkg.visibility}, integrity=${stored.version.integrity.slice(0, 22)}..., lifecycleScripts=${stored.version.lifecycleScripts.length}`,
    });
    persistNow();
    res.status(201).json({ package: stored.pkg, version: stored.version });
  });

  app.post('/api/studio/packages/account/import', jsonBody, async (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    if (state.settings.offlineMode || !state.settings.allowExternalImport) {
      res.status(403).json({
        code: 'EXTERNAL_IMPORT_DISABLED',
        error:
          'External package import is disabled in closed/offline mode. Disable offlineMode and enable allowExternalImport explicitly to import from an external registry.',
      });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const pkgName = typeof body.name === 'string' ? body.name.trim() : '';
    const version = typeof body.version === 'string' ? body.version.trim() : 'latest';
    const sourceRegistry =
      typeof body.registryUrl === 'string' && body.registryUrl.trim()
        ? body.registryUrl.trim().replace(/\/+$/, '')
        : 'https://registry.npmjs.org';
    if (!isValidNpmPackageName(pkgName)) {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Valid npm package name is required.' });
      return;
    }
    const safeSource = assertSafeExternalHttpsUrl(sourceRegistry);
    if (!safeSource.ok) {
      res.status(400).json({ code: 'INVALID_INPUT', error: safeSource.error });
      return;
    }
    const doFetch = options.fetchFn ?? fetch;
    try {
      const metaRes = await doFetch(`${sourceRegistry}/${encodeURIComponent(pkgName)}`, {
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (!metaRes.ok) {
        res.status(502).json({ code: 'UPSTREAM_ERROR', error: `Upstream registry returned HTTP ${metaRes.status}.` });
        return;
      }
      const meta = (await metaRes.json()) as {
        'dist-tags'?: Record<string, string>;
        versions?: Record<string, { dist?: { tarball?: string; integrity?: string } }>;
      };
      const resolvedVersion =
        version === 'latest' ? meta['dist-tags']?.latest ?? '' : version;
      const dist = meta.versions?.[resolvedVersion]?.dist;
      if (!dist?.tarball) {
        res.status(404).json({ code: 'NOT_FOUND', error: `Version "${version}" not found upstream.` });
        return;
      }
      const safeTarballUrl = assertSafeExternalHttpsUrl(dist.tarball);
      if (!safeTarballUrl.ok) {
        res.status(400).json({ code: 'INVALID_INPUT', error: safeTarballUrl.error });
        return;
      }
      const tgzRes = await doFetch(dist.tarball, {
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (!tgzRes.ok) {
        res.status(502).json({ code: 'UPSTREAM_ERROR', error: `Tarball download failed with HTTP ${tgzRes.status}.` });
        return;
      }
      const contentLenHeader = tgzRes.headers?.get?.('content-length');
      if (contentLenHeader) {
        const declaredSize = Number(contentLenHeader);
        if (Number.isFinite(declaredSize) && declaredSize > MAX_TARBALL_COMPRESSED_BYTES) {
          res.status(413).json({
            code: 'ARCHIVE_TOO_LARGE',
            error: `Upstream tarball exceeds maximum compressed size (${MAX_TARBALL_COMPRESSED_BYTES} bytes).`,
          });
          return;
        }
      }
      const tgzBuffer = Buffer.from(await tgzRes.arrayBuffer());
      if (tgzBuffer.length > MAX_TARBALL_COMPRESSED_BYTES) {
        res.status(413).json({
          code: 'ARCHIVE_TOO_LARGE',
          error: `Upstream tarball exceeds maximum compressed size (${MAX_TARBALL_COMPRESSED_BYTES} bytes).`,
        });
        return;
      }
      if (dist.integrity) {
        const computed = computeTarballIntegrity(tgzBuffer).integrity;
        if (computed !== dist.integrity) {
          res.status(422).json({ code: 'INTEGRITY_MISMATCH', error: 'Downloaded tarball failed SRI integrity check.' });
          return;
        }
      }
      const stored = storeVersionFromTarball({
        tgzBuffer,
        actorId: admin.actorId,
        source: 'import',
        visibility: 'private',
        origin: 'imported',
        originalSource: `${sourceRegistry}/${pkgName}@${resolvedVersion}`,
      });
      if (!stored.ok) {
        res.status(stored.status).json({ code: stored.code, error: stored.error });
        return;
      }
      pushAudit({
        scope: 'account',
        actorId: admin.actorId,
        action: 'import-package',
        target: `${stored.pkg.name}@${stored.version.version}`,
        outcome: 'allowed',
        detail: `Imported from ${sourceRegistry} and stored internally.`,
      });
      persistNow();
      res.status(201).json({ package: stored.pkg, version: stored.version });
    } catch (err) {
      res.status(502).json({
        code: 'UPSTREAM_ERROR',
        error: err instanceof Error ? err.message : 'External import failed.',
      });
    }
  });

  app.patch('/api/studio/packages/account/:pkgKey', jsonBody, (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const pkg = getPackageByNameOrKey(String(req.params.pkgKey));
    if (!pkg) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Account package not found.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.visibility === 'published' || body.visibility === 'private' || body.visibility === 'internal') {
      pkg.visibility = body.visibility;
    }
    if (body.distTags && typeof body.distTags === 'object' && !Array.isArray(body.distTags)) {
      for (const [tag, ver] of Object.entries(body.distTags as Record<string, unknown>)) {
        if (isSafeDistTag(tag) && typeof ver === 'string' && pkg.versions[ver]) {
          pkg.distTags[tag] = ver;
        }
      }
    }
    pkg.updatedAt = new Date().toISOString();
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'update-package',
      target: pkg.name,
      outcome: 'allowed',
      detail: `visibility=${pkg.visibility}, distTags=${JSON.stringify(pkg.distTags)}`,
    });
    persistNow();
    res.json({ package: pkg });
  });

  app.post('/api/studio/packages/account/:pkgKey/:version/deprecate', jsonBody, (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const pkg = getPackageByNameOrKey(String(req.params.pkgKey));
    if (!pkg) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Account package not found.' });
      return;
    }
    const verStr = String(req.params.version);
    const ver = pkg.versions[verStr];
    if (!ver) {
      res.status(404).json({ code: 'NOT_FOUND', error: `Version "${verStr}" not found.` });
      return;
    }
    const body = (req.body ?? {}) as { message?: string };
    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim().slice(0, 240)
        : `Deprecated version ${verStr}`;
    ver.deprecated = message;
    pkg.updatedAt = new Date().toISOString();
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'deprecate-version',
      target: `${pkg.name}@${verStr}`,
      outcome: 'allowed',
      detail: message,
    });
    persistNow();
    res.json({ ok: true, package: pkg, version: ver });
  });

  app.get('/api/studio/packages/account/:pkgKey/:version/download', (req: Request, res: Response) => {
    const actor = requireAuthenticatedUser(req, res);
    if (!actor) return;
    const pkg = getPackageByNameOrKey(String(req.params.pkgKey));
    if (!pkg) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Package not found.' });
      return;
    }
    if (!actor.isSuperAdmin && pkg.visibility === 'private' && pkg.ownerId !== actor.actorId) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Private package access denied.' });
      return;
    }
    const ver = resolveBestVersion(pkg, String(req.params.version));
    if (!ver) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Requested version not found.' });
      return;
    }
    const absPath = resolveArtifactPath(ver.artifactFile);
    if (!fs.existsSync(absPath)) {
      res.status(404).json({ code: 'ARTIFACT_MISSING', error: 'Package archive file missing from storage.' });
      return;
    }
    pkg.downloadsCount += 1;
    persistNow();
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('X-Valdevra-Integrity', ver.integrity);
    res.setHeader('Content-Disposition', `attachment; filename="${pkg.key}-${ver.version}.tgz"`);
    res.sendFile(absPath);
  });

  app.get('/api/studio/packages/closure/:pkgKey/:version', (req: Request, res: Response) => {
    const actor = requireAuthenticatedUser(req, res);
    if (!actor) return;
    const pkg = getPackageByNameOrKey(String(req.params.pkgKey));
    if (pkg && !actor.isSuperAdmin && pkg.visibility === 'private' && pkg.ownerId !== actor.actorId) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Private package access denied.' });
      return;
    }
    const lookupName = pkg ? pkg.name : String(req.params.pkgKey);
    const closure = computeDependencyClosure(
      lookupName,
      String(req.params.version),
      (dep) => actor.isSuperAdmin || dep.ownerId === actor.actorId
    );
    res.json(closure);
  });

  // --- Backup & Restore ---
  app.post('/api/studio/packages/backup', (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const artifacts: Record<string, string> = {};
    for (const pkg of Object.values(state.packages)) {
      for (const ver of Object.values(pkg.versions)) {
        const abs = resolveArtifactPath(ver.artifactFile);
        if (fs.existsSync(abs)) {
          artifacts[ver.artifactFile] = fs.readFileSync(abs).toString('base64');
        }
      }
    }
    const payload = {
      schema: 'valdevra-package-ecosystem-backup-v1',
      createdAt: new Date().toISOString(),
      createdBy: admin.actorId,
      packages: state.packages,
      settings: state.settings,
      artifacts,
    };
    const bodyJson = JSON.stringify(payload);
    const sha256 = crypto.createHash('sha256').update(bodyJson, 'utf8').digest('hex');
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'backup-export',
      target: 'account-repository',
      outcome: 'allowed',
      detail: `Exported ${Object.keys(state.packages).length} package(s), ${Object.keys(artifacts).length} artifact(s).`,
    });
    persistNow();
    res.json({ sha256, backup: payload });
  });

  app.post('/api/studio/packages/restore', jsonBody, (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const body = (req.body ?? {}) as { sha256?: string; backup?: Record<string, unknown> };
    const backup = body.backup;
    if (!backup || backup.schema !== 'valdevra-package-ecosystem-backup-v1') {
      res.status(400).json({ code: 'INVALID_BACKUP', error: 'Invalid backup schema.' });
      return;
    }
    if (body.sha256) {
      const check = crypto.createHash('sha256').update(JSON.stringify(backup), 'utf8').digest('hex');
      const provided = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : '';
      const a = Buffer.from(check, 'utf8');
      const b = Buffer.from(provided, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(422).json({ code: 'CHECKSUM_MISMATCH', error: 'Backup SHA-256 verification failed.' });
        return;
      }
    }
    const artifacts = (backup.artifacts ?? {}) as Record<string, unknown>;
    const validatedArtifacts: Array<{ abs: string; buf: Buffer }> = [];
    for (const [relPath, b64] of Object.entries(artifacts)) {
      if (
        typeof b64 !== 'string' ||
        relPath.includes('..') ||
        relPath.includes('\\') ||
        relPath.includes('\0') ||
        path.isAbsolute(relPath)
      ) {
        res.status(400).json({ code: 'INVALID_BACKUP', error: `Unsafe artifact path in backup: "${relPath}".` });
        return;
      }
      let abs: string;
      try {
        abs = resolveArtifactPath(relPath);
      } catch {
        res.status(400).json({ code: 'INVALID_BACKUP', error: `Unsafe artifact path in backup: "${relPath}".` });
        return;
      }
      validatedArtifacts.push({ abs, buf: Buffer.from(b64, 'base64') });
    }
    let restoredArtifacts = 0;
    for (const { abs, buf } of validatedArtifacts) {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, buf, { mode: 0o600 });
      restoredArtifacts += 1;
    }
    const pkgs = (backup.packages ?? {}) as Record<string, AccountPackageRecord>;
    let restoredPackages = 0;
    for (const [name, rec] of Object.entries(pkgs)) {
      if (FORBIDDEN_KEYS.has(name) || hasUnsafeKey(rec)) continue;
      if (!isValidNpmPackageName(name) || !rec || typeof rec !== 'object') continue;
      const versions = rec.versions && typeof rec.versions === 'object' ? rec.versions : {};
      let unsafeArtifact = false;
      for (const v of Object.values(versions)) {
        if (!v || typeof v !== 'object' || typeof v.artifactFile !== 'string') {
          unsafeArtifact = true;
          break;
        }
        try {
          resolveArtifactPath(v.artifactFile);
        } catch {
          unsafeArtifact = true;
          break;
        }
      }
      if (unsafeArtifact) continue;
      state.packages[name] = rec;
      restoredPackages += 1;
    }
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'backup-restore',
      target: 'account-repository',
      outcome: 'allowed',
      detail: `Restored ${restoredPackages} package(s) and ${restoredArtifacts} artifact(s).`,
    });
    persistNow();
    res.json({ ok: true, restoredPackages, restoredArtifacts });
  });

  // --- Access Tokens ---
  app.get('/api/studio/packages/tokens', (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    res.json({ tokens: state.tokens.map(sanitizeTokenResponse) });
  });

  app.post('/api/studio/packages/tokens', jsonBody, (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 80) : 'Package Token';
    const rawProjectId = typeof body.projectId === 'string' && body.projectId.trim() ? body.projectId.trim() : null;
    if (rawProjectId && (!safeId(rawProjectId) || !options.projectExists(rawProjectId))) {
      res.status(404).json({ code: 'PROJECT_NOT_FOUND', error: `Project "${rawProjectId}" not found.` });
      return;
    }
    const rawScopes = Array.isArray(body.scopes) ? body.scopes : ['read'];
    const scopes = Array.from(
      new Set(rawScopes.filter((s): s is 'read' | 'publish' => s === 'read' || s === 'publish'))
    );
    if (scopes.length === 0) scopes.push('read');

    const expiresInDays =
      typeof body.expiresInDays === 'number' && Number.isFinite(body.expiresInDays) && body.expiresInDays > 0
        ? Math.min(365, Math.floor(body.expiresInDays))
        : null;

    const rawToken = `vdrpkg_${crypto.randomBytes(24).toString('hex')}`;
    const record: RegistryAccessTokenRecord = {
      id: makeId('tok'),
      label: label || 'Package Token',
      tokenHash: hashToken(rawToken),
      projectId: rawProjectId,
      scopes,
      createdBy: admin.actorId,
      createdAt: new Date().toISOString(),
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 86400_000).toISOString() : null,
      revokedAt: null,
      lastUsedAt: null,
    };
    state.tokens.unshift(record);
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'create-token',
      target: record.id,
      projectId: rawProjectId ?? undefined,
      outcome: 'allowed',
      detail: `Created scoped token "${record.label}" (${scopes.join(',')}) for ${rawProjectId ?? 'account'}.`,
    });
    persistNow();
    res.status(201).json({
      token: rawToken, // Returned once only
      record: sanitizeTokenResponse(record),
    });
  });

  app.delete('/api/studio/packages/tokens/:tokenId', (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    const tok = state.tokens.find((t) => t.id === String(req.params.tokenId));
    if (!tok) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Token not found.' });
      return;
    }
    tok.revokedAt = new Date().toISOString();
    pushAudit({
      scope: 'account',
      actorId: admin.actorId,
      action: 'revoke-token',
      target: tok.id,
      outcome: 'allowed',
      detail: `Revoked token "${tok.label}".`,
    });
    persistNow();
    res.json({ ok: true, record: sanitizeTokenResponse(tok) });
  });

  // --- Migration Status, Rollback & Audit ---
  app.get('/api/studio/packages/migration/status', (req: Request, res: Response) => {
    if (!requireAuthenticatedUser(req, res)) return;
    res.json({ migration: state.migration });
  });

  app.post('/api/studio/packages/migration/rollback', (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    state.migration.status = 'rolled-back';
    state.migration.rolledBackAt = new Date().toISOString();
    pushAudit({
      scope: 'migration',
      actorId: admin.actorId,
      action: 'catalog-migration-rollback',
      target: state.migration.source,
      outcome: 'allowed',
      detail: 'Rolled back Packages Catalog projection metadata. Master Plugin Registry and projects untouched.',
    });
    persistNow();
    res.json({ ok: true, migration: state.migration });
  });

  app.post('/api/studio/packages/migration/apply', (req: Request, res: Response) => {
    const admin = requireSuperAdmin(req, res);
    if (!admin) return;
    state.migration = buildInitialMigrationState();
    pushAudit({
      scope: 'migration',
      actorId: admin.actorId,
      action: 'catalog-migration-applied',
      target: state.migration.source,
      outcome: 'allowed',
      detail: `Applied projection of ${state.migration.migratedCount} specs + ${state.migration.workspaceCount} workspace packages.`,
    });
    persistNow();
    res.json({ ok: true, migration: state.migration });
  });

  app.get('/api/studio/packages/audit', (req: Request, res: Response) => {
    if (!requireSuperAdmin(req, res)) return;
    res.json({ audit: state.audit.slice(0, 200) });
  });

  // =========================================================================
  // 2. INTERNAL NPM-COMPATIBLE REGISTRY (/api/studio/npm/*)
  // =========================================================================
  // Uses raw req.url parsing inside app.use to support both @scope/pkg and
  // @scope%2fpkg cleanly under Express 5.

  const npmHandler = express.Router();
  npmHandler.use(express.json({ limit: '24mb', strict: false }));

  npmHandler.use((req: Request, res: Response) => {
    const rawPathOnly = (req.url || '/').split('?')[0]!;
    const decodedPath = (() => {
      try {
        return decodeURIComponent(rawPathOnly);
      } catch {
        return rawPathOnly;
      }
    })();

    // Ping endpoint
    if (req.method === 'GET' && decodedPath === '/-/ping') {
      res.json({});
      return;
    }

    // dist-tags endpoints: /-/package/:name/dist-tags(/:tag)
    const distTagMatch = /^\/-\/package\/((?:@[^/]+\/)?[^/]+)\/dist-tags(?:\/([^/]+))?$/.exec(decodedPath);
    if (distTagMatch) {
      const pkgName = distTagMatch[1]!;
      const tag = distTagMatch[2];
      const isWrite = req.method === 'PUT' || req.method === 'POST' || req.method === 'DELETE';
      const npmActor = resolveNpmActor(req, isWrite ? 'publish' : 'read');
      if (!npmActor.ok) {
        res.status(npmActor.status).json({ error: npmActor.error });
        return;
      }
      const pkg = getPackageByNameOrKey(pkgName);
      if (!pkg) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      if (!npmActor.isSuperAdmin && pkg.visibility === 'private') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      if (req.method === 'GET' && !tag) {
        res.json(pkg.distTags);
        return;
      }
      if ((req.method === 'PUT' || req.method === 'POST') && tag) {
        if (!isSafeDistTag(tag)) {
          res.status(400).json({ error: 'Invalid dist-tag.' });
          return;
        }
        const versionStr = typeof req.body === 'string' ? req.body.trim().replace(/^"|"$/g, '') : String(req.body?.version ?? '').trim();
        if (!pkg.versions[versionStr]) {
          res.status(404).json({ error: `Version "${versionStr}" does not exist.` });
          return;
        }
        pkg.distTags[tag] = versionStr;
        pkg.updatedAt = new Date().toISOString();
        pushAudit({
          scope: 'npm',
          actorId: npmActor.actorId,
          action: 'dist-tag-set',
          target: `${pkg.name}:${tag}`,
          outcome: 'allowed',
          detail: `Set dist-tag ${tag} -> ${versionStr}`,
        });
        persistNow();
        res.json({ ok: 'dist-tag updated', 'dist-tags': pkg.distTags });
        return;
      }
      if (req.method === 'DELETE' && tag && tag !== 'latest') {
        if (!isSafeDistTag(tag)) {
          res.status(400).json({ error: 'Invalid dist-tag.' });
          return;
        }
        const previousVersion = pkg.distTags[tag];
        delete pkg.distTags[tag];
        pkg.updatedAt = new Date().toISOString();
        pushAudit({
          scope: 'npm',
          actorId: npmActor.actorId,
          action: 'dist-tag-remove',
          target: `${pkg.name}:${tag}`,
          outcome: 'allowed',
          detail: previousVersion ? `Removed dist-tag ${tag} (was ${previousVersion})` : `Removed dist-tag ${tag}`,
        });
        persistNow();
        res.json({ ok: 'dist-tag removed', 'dist-tags': pkg.distTags });
        return;
      }
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    // Tarball download: /@scope/pkg/-/file.tgz or /pkg/-/file.tgz
    const tarballMatch = /^\/((?:@[^/]+\/)?[^/]+)\/-\/([^/]+\.tgz)$/.exec(decodedPath);
    if (req.method === 'GET' && tarballMatch) {
      const npmActor = resolveNpmActor(req, 'read');
      if (!npmActor.ok) {
        res.status(npmActor.status).json({ error: npmActor.error });
        return;
      }
      const pkgName = tarballMatch[1]!;
      const fileName = tarballMatch[2]!;
      const pkg = getPackageByNameOrKey(pkgName);
      if (!pkg) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      if (!npmActor.isSuperAdmin && pkg.visibility === 'private') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const basePkgName = pkg.name.split('/').pop()!;
      const verStr = fileName.replace(new RegExp(`^${basePkgName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-`), '').replace(/\.tgz$/, '');
      const ver = pkg.versions[verStr];
      if (!ver) {
        res.status(404).json({ error: 'Tarball version not found' });
        return;
      }
      const absPath = resolveArtifactPath(ver.artifactFile);
      if (!fs.existsSync(absPath)) {
        res.status(404).json({ error: 'Tarball artifact missing' });
        return;
      }
      pkg.downloadsCount += 1;
      persistNow();
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Valdevra-Integrity', ver.integrity);
      res.sendFile(absPath);
      return;
    }

    // Packument GET or Publish PUT: /@scope/pkg or /pkg
    const pkgMatch = /^\/((?:@[^/]+\/)?[^/]+)$/.exec(decodedPath);
    if (pkgMatch) {
      const pkgName = pkgMatch[1]!;
      if (req.method === 'GET') {
        const npmActor = resolveNpmActor(req, 'read');
        if (!npmActor.ok) {
          res.status(npmActor.status).json({ error: npmActor.error });
          return;
        }
        const pkg = getPackageByNameOrKey(pkgName);
        if (!pkg) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        if (!npmActor.isSuperAdmin && pkg.visibility === 'private') {
          res.status(403).json({ error: 'Forbidden' });
          return;
        }
        const registryBase = getRegistryBaseUrl(req);
        const versionsOut: Record<string, unknown> = {};
        const timeOut: Record<string, string> = {
          created: pkg.createdAt,
          modified: pkg.updatedAt,
        };
        const baseShort = pkg.name.split('/').pop()!;
        for (const [vStr, vRec] of Object.entries(pkg.versions)) {
          timeOut[vStr] = vRec.publishedAt;
          versionsOut[vStr] = {
            name: pkg.name,
            version: vStr,
            description: vRec.description,
            license: vRec.license,
            main: vRec.main,
            module: vRec.module,
            types: vRec.types,
            dependencies: vRec.dependencies,
            peerDependencies: vRec.peerDependencies,
            optionalDependencies: vRec.optionalDependencies,
            ...(vRec.deprecated ? { deprecated: vRec.deprecated } : {}),
            _id: `${pkg.name}@${vStr}`,
            dist: {
              integrity: vRec.integrity,
              shasum: vRec.shasum,
              tarball: `${registryBase}/${pkg.name}/-/${baseShort}-${vStr}.tgz`,
            },
          };
        }
        res.json({
          _id: pkg.name,
          name: pkg.name,
          description: pkg.description,
          organization: pkg.organization || (pkg.name.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`) ? VALDEVRA_ORGANIZATION_NAME : 'Account'),
          scope: pkg.scope ?? null,
          isFirstParty: pkg.isFirstParty ?? pkg.name.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`),
          'dist-tags': pkg.distTags,
          versions: versionsOut,
          time: timeOut,
          license: pkg.license,
        });
        return;
      }

      if (req.method === 'PUT') {
        const npmActor = resolveNpmActor(req, 'publish');
        if (!npmActor.ok) {
          res.status(npmActor.status).json({ error: npmActor.error });
          return;
        }
        if (!isValidNpmPackageName(pkgName)) {
          res.status(400).json({ error: 'Invalid package name' });
          return;
        }
        const body = (req.body ?? {}) as {
          'dist-tags'?: Record<string, string>;
          _attachments?: Record<string, { data?: string }>;
        };
        const attachments = body._attachments ?? {};
        const firstAttachment = Object.values(attachments)[0];
        if (!firstAttachment?.data) {
          res.status(400).json({ error: 'Missing _attachments tarball data.' });
          return;
        }
        if (pkgName.startsWith(`${VALDEVRA_ORGANIZATION_SCOPE}/`) && !npmActor.isSuperAdmin) {
          res.status(403).json({
            code: 'RESERVED_FIRST_PARTY_SCOPE',
            error: `Only account owners can publish under "${VALDEVRA_ORGANIZATION_SCOPE}".`,
          });
          return;
        }
        const distTag = Object.keys(body['dist-tags'] ?? {})[0] || 'latest';
        const stored = storeVersionFromTarball({
          tgzBuffer: Buffer.from(firstAttachment.data, 'base64'),
          actorId: npmActor.actorId,
          source: 'npm-cli',
          visibility: 'published',
          origin: pkgName.startsWith('@valdevra/') ? 'framework' : 'account-owned',
          distTag,
          expectedPackageName: pkgName,
        });
        if (!stored.ok) {
          res.status(stored.status).json({ code: stored.code, error: stored.error });
          return;
        }
        pushAudit({
          scope: 'npm',
          actorId: npmActor.actorId,
          action: 'npm-publish',
          target: `${stored.pkg.name}@${stored.version.version}`,
          outcome: 'allowed',
          detail: `Published via internal npm registry (${stored.version.integrity.slice(0, 22)}...).`,
        });
        persistNow();
        res.status(201).json({ ok: true, id: `${stored.pkg.name}@${stored.version.version}` });
        return;
      }
    }

    res.status(404).json({ error: 'Not found in Valdevra internal npm registry' });
  });

  app.use('/api/studio/npm', npmHandler);

  // =========================================================================
  // 3. PROJECT-SCOPED PACKAGE REPOSITORIES & MANAGER
  // =========================================================================

  const ensureProjectAuth = (
    req: Request,
    res: Response,
    permission: ProjectPermission
  ): { projectId: string; actorId: string; isSuperAdmin: boolean } | null => {
    const projectId = safeId(req.params.id);
    // Authenticate FIRST (401 before 404)
    const authActor = requireAuthenticatedUser(req, res);
    if (!authActor) return null;
    if (!projectId || !options.projectExists(projectId)) {
      res.status(404).json({ code: 'PROJECT_NOT_FOUND', error: 'Project not found.' });
      return null;
    }
    const perm = options.authorizeProjectPermission(req, res, projectId, permission);
    if (!perm.ok) return null;
    return { projectId, actorId: perm.actorId, isSuperAdmin: authActor.isSuperAdmin };
  };

  app.get('/api/studio/projects/:id/packages', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:read');
    if (!auth) return;
    const repos = (state.repositories[auth.projectId] ?? []).map(sanitizeRepoResponse);
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const packages = Object.values(pkgMap).map((rec) => {
      const rawAccountPkg = getPackageByNameOrKey(rec.name);
      const canSeeAccountPkg =
        rawAccountPkg &&
        (auth.isSuperAdmin || rawAccountPkg.visibility !== 'private' || rawAccountPkg.ownerId === auth.actorId);
      const accountPkg = canSeeAccountPkg ? rawAccountPkg : null;
      const latestVersion = accountPkg?.distTags.latest ?? rec.version;
      const updateAvailable = Boolean(
        accountPkg && latestVersion && latestVersion !== rec.version && rec.installedAt
      );
      return {
        ...rec,
        latestAvailableVersion: latestVersion,
        updateAvailable,
      };
    });
    const history = state.projectHistory[auth.projectId] ?? [];
    res.json({
      projectId: auth.projectId,
      storageNamespace: `project/${auth.projectId}/packages/`,
      repositories: repos,
      packages,
      history: history.slice(0, 100),
      offlineMode: state.settings.offlineMode,
      internalRegistryUrl: getRegistryBaseUrl(req),
    });
  });

  app.post('/api/studio/projects/:id/packages/repositories', jsonBody, (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : 'Valdevra Internal Registry';
    const registryUrl = typeof body.registryUrl === 'string' && body.registryUrl.trim()
      ? body.registryUrl.trim().replace(/\/+$/, '')
      : getRegistryBaseUrl(req);
    let parsedRepoUrl: URL;
    try {
      parsedRepoUrl = new URL(registryUrl);
    } catch {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Repository URL is invalid.' });
      return;
    }
    if (parsedRepoUrl.protocol !== 'http:' && parsedRepoUrl.protocol !== 'https:') {
      res.status(400).json({ code: 'INVALID_INPUT', error: 'Repository URL must start with http:// or https://.' });
      return;
    }
    if (parsedRepoUrl.username || parsedRepoUrl.password) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Embedded credentials are not allowed in repository URLs. Use authMode instead.',
      });
      return;
    }
    const rawScopes = Array.isArray(body.scopes) ? body.scopes : ['@valdevra'];
    const scopes = Array.from(
      new Set(
        rawScopes
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => (s.trim().startsWith('@') ? s.trim() : `@${s.trim()}`))
          .slice(0, 12)
      )
    );
    const authMode: ProjectRepositoryRecord['authMode'] =
      body.authMode === 'project-token' || body.authMode === 'bearer-secret'
        ? body.authMode
        : 'none';

    let encryptedCredential: EncryptedVaultEnvelope | undefined;
    let credentialConfigured = false;
    if (authMode === 'bearer-secret' && typeof body.secretToken === 'string' && body.secretToken.trim()) {
      if (!isConfigVaultMasterKeyConfigured()) {
        res.status(400).json({
          code: 'VAULT_KEY_MISSING',
          error: 'VALDEVRA_CONFIG_MASTER_KEY must be configured on the server before storing encrypted repository credentials.',
        });
        return;
      }
      encryptedCredential = encryptVaultSecret(
        body.secretToken.trim(),
        `pkg-repo:${auth.projectId}:${name}`
      );
      credentialConfigured = true;
    } else if (authMode === 'project-token' && typeof body.tokenRefId === 'string') {
      const tok = state.tokens.find((t) => t.id === body.tokenRefId && t.projectId === auth.projectId && !t.revokedAt);
      if (!tok) {
        res.status(400).json({ code: 'INVALID_TOKEN_REF', error: 'Referenced project-scoped token not found or revoked.' });
        return;
      }
      credentialConfigured = true;
    }

    const now = new Date().toISOString();
    const repo: ProjectRepositoryRecord = {
      id: makeId('repo'),
      projectId: auth.projectId,
      name,
      registryUrl,
      scopes,
      authMode,
      tokenRefId: authMode === 'project-token' && typeof body.tokenRefId === 'string' ? body.tokenRefId : undefined,
      encryptedCredential,
      credentialConfigured,
      status: 'active',
      lastSyncedAt: null,
      discoveredCount: 0,
      createdBy: auth.actorId,
      createdAt: now,
      updatedAt: now,
    };

    const list = state.repositories[auth.projectId] ?? [];
    list.push(repo);
    state.repositories[auth.projectId] = list;

    pushProjectHistory(auth.projectId, {
      packageName: name,
      action: 'repo-added',
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Added repository "${name}" (${registryUrl}) with scopes ${scopes.join(', ')}. No packages installed or activated.`,
    });
    pushAudit({
      scope: 'project',
      projectId: auth.projectId,
      actorId: auth.actorId,
      action: 'repo-added',
      target: repo.id,
      outcome: 'allowed',
      detail: `Project-scoped repository added (${scopes.join(', ')}).`,
    });
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    persistNow();
    res.status(201).json({ repository: sanitizeRepoResponse(repo) });
  });

  app.delete('/api/studio/projects/:id/packages/repositories/:repoId', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const list = state.repositories[auth.projectId] ?? [];
    const idx = list.findIndex((r) => r.id === String(req.params.repoId));
    if (idx === -1) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Repository not found in this project.' });
      return;
    }
    const [removed] = list.splice(idx, 1);
    state.repositories[auth.projectId] = list;
    pushProjectHistory(auth.projectId, {
      packageName: removed!.name,
      action: 'repo-removed',
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Removed repository "${removed!.name}" from project "${auth.projectId}".`,
    });
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    persistNow();
    res.json({ ok: true });
  });

  app.post('/api/studio/projects/:id/packages/repositories/:repoId/sync', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const list = state.repositories[auth.projectId] ?? [];
    const repo = list.find((r) => r.id === String(req.params.repoId));
    if (!repo) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Repository not found in this project.' });
      return;
    }
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    let discovered = 0;
    const now = new Date().toISOString();
    for (const pkg of Object.values(state.packages)) {
      if (pkg.visibility === 'private' && !auth.isSuperAdmin && pkg.ownerId !== auth.actorId) {
        continue;
      }
      const scopeMatches = repo.scopes.some((s) => pkg.name.startsWith(`${s}/`) || s === '*');
      if (!scopeMatches && repo.scopes.length > 0) continue;
      const latest = pkg.distTags.latest;
      const ver = latest ? pkg.versions[latest] : Object.values(pkg.versions)[0];
      if (!ver) continue;
      discovered += 1;
      if (!pkgMap[pkg.key]) {
        pkgMap[pkg.key] = {
          name: pkg.name,
          key: pkg.key,
          repositoryId: repo.id,
          version: ver.version,
          integrity: ver.integrity,
          state: 'AVAILABLE',
          enabled: false,
          downloadedAt: null,
          installedAt: null,
          enabledAt: null,
          disabledAt: null,
          lifecycleScriptsDetected: ver.lifecycleScripts,
          lifecycleScriptsExecuted: false,
          dependencies: ver.dependencies,
          rollbackSnapshots: [],
          lastError: null,
          updatedAt: now,
        };
      }
    }
    state.projectPackages[auth.projectId] = pkgMap;
    repo.lastSyncedAt = now;
    repo.discoveredCount = discovered;
    repo.updatedAt = now;
    pushProjectHistory(auth.projectId, {
      packageName: repo.name,
      action: 'repo-synced',
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Synced metadata for ${discovered} available package(s). Zero packages downloaded or installed.`,
    });
    persistNow();
    res.json({ repository: sanitizeRepoResponse(repo), discovered });
  });

  app.post('/api/studio/projects/:id/packages/download', jsonBody, (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const pkgName = typeof body.name === 'string' ? body.name.trim() : '';
    const requestedVersion = typeof body.version === 'string' ? body.version.trim() : 'latest';
    const pkg = getPackageByNameOrKey(pkgName);
    if (!pkg) {
      res.status(404).json({ code: 'NOT_FOUND', error: `Package "${pkgName}" not found in internal repository.` });
      return;
    }
    if (pkg.visibility === 'private' && !auth.isSuperAdmin && pkg.ownerId !== auth.actorId) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Private package access denied.' });
      return;
    }
    const activeRepos = (state.repositories[auth.projectId] ?? []).filter((r) => r.status === 'active');
    if (activeRepos.length === 0) {
      res.status(400).json({
        code: 'REPOSITORY_REQUIRED',
        error: 'Add an active package repository to this project before downloading packages.',
      });
      return;
    }
    const ver = resolveBestVersion(pkg, requestedVersion);
    if (!ver) {
      res.status(404).json({ code: 'NOT_FOUND', error: `Version "${requestedVersion}" not found for "${pkg.name}".` });
      return;
    }
    const srcArtifact = resolveArtifactPath(ver.artifactFile);
    if (!fs.existsSync(srcArtifact)) {
      res.status(404).json({ code: 'ARTIFACT_MISSING', error: 'Artifact file is missing in account storage.' });
      return;
    }
    const tgzBuf = fs.readFileSync(srcArtifact);
    const actualIntegrity = computeTarballIntegrity(tgzBuf).integrity;
    if (actualIntegrity !== ver.integrity) {
      res.status(422).json({ code: 'INTEGRITY_MISMATCH', error: 'Stored archive failed SHA-512 integrity verification.' });
      return;
    }

    const projRoot = resolveProjectPackagesRoot(auth.projectId);
    const downloadDest = assertContained(
      projRoot,
      path.join(projRoot, 'downloads', `${pkg.key}-${ver.version}.tgz`)
    );
    fs.mkdirSync(path.dirname(downloadDest), { recursive: true });
    fs.writeFileSync(downloadDest, tgzBuf, { mode: 0o600 });

    const now = new Date().toISOString();
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const prev = pkgMap[pkg.key];
    pkgMap[pkg.key] = {
      name: pkg.name,
      key: pkg.key,
      repositoryId: activeRepos[0]!.id,
      version: ver.version,
      integrity: ver.integrity,
      state: prev?.installedAt ? prev.state : 'DOWNLOADED',
      enabled: prev?.enabled ?? false,
      downloadedAt: now,
      installedAt: prev?.installedAt ?? null,
      enabledAt: prev?.enabledAt ?? null,
      disabledAt: prev?.disabledAt ?? null,
      lifecycleScriptsDetected: ver.lifecycleScripts,
      lifecycleScriptsExecuted: false,
      dependencies: ver.dependencies,
      rollbackSnapshots: prev?.rollbackSnapshots ?? [],
      lastError: null,
      updatedAt: now,
    };
    state.projectPackages[auth.projectId] = pkgMap;
    pushProjectHistory(auth.projectId, {
      packageName: pkg.name,
      action: 'download',
      toVersion: ver.version,
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Downloaded verified tarball into isolated project storage. Not installed or activated.`,
    });
    persistNow();
    res.json({ package: pkgMap[pkg.key] });
  });

  app.post('/api/studio/projects/:id/packages/install', jsonBody, (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const pkgName = typeof body.name === 'string' ? body.name.trim() : '';
    const requestedVersion = typeof body.version === 'string' ? body.version.trim() : 'latest';
    const pkg = getPackageByNameOrKey(pkgName);
    if (!pkg) {
      res.status(404).json({ code: 'NOT_FOUND', error: `Package "${pkgName}" not found in internal repository.` });
      return;
    }
    if (pkg.visibility === 'private' && !auth.isSuperAdmin && pkg.ownerId !== auth.actorId) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Private package access denied.' });
      return;
    }
    const activeRepos = (state.repositories[auth.projectId] ?? []).filter((r) => r.status === 'active');
    if (activeRepos.length === 0) {
      res.status(400).json({
        code: 'REPOSITORY_REQUIRED',
        error: 'Register an active package repository in this project before installing packages.',
      });
      return;
    }
    const ver = resolveBestVersion(pkg, requestedVersion);
    if (!ver) {
      res.status(404).json({ code: 'NOT_FOUND', error: `Version "${requestedVersion}" not found.` });
      return;
    }

    // Strict dependency closure check — NO silent external fallback in offline/internal mode
    const closure = computeDependencyClosure(
      pkg.name,
      ver.version,
      (dep) => auth.isSuperAdmin || dep.ownerId === auth.actorId
    );
    if (!closure.ok) {
      const reason =
        closure.circular.length > 0
          ? `Circular dependency detected: ${closure.circular.map((c) => c.join(' -> ')).join('; ')}`
          : `Missing required internal dependencies (offline/internal mode blocks silent external fetch): ${closure.missing
              .filter((m) => !m.optional)
              .map((m) => `${m.dependency}@${m.range} (from ${m.parent})`)
              .join(', ')}`;
      pushProjectHistory(auth.projectId, {
        packageName: pkg.name,
        action: 'install',
        toVersion: ver.version,
        outcome: 'failed',
        actorId: auth.actorId,
        detail: reason,
      });
      persistNow();
      res.status(422).json({ code: 'DEPENDENCY_CLOSURE_FAILED', error: reason, closure });
      return;
    }

    const srcArtifact = resolveArtifactPath(ver.artifactFile);
    if (!fs.existsSync(srcArtifact)) {
      res.status(404).json({ code: 'ARTIFACT_MISSING', error: 'Artifact file missing in storage.' });
      return;
    }
    const tgzBuf = fs.readFileSync(srcArtifact);
    if (computeTarballIntegrity(tgzBuf).integrity !== ver.integrity) {
      res.status(422).json({ code: 'INTEGRITY_MISMATCH', error: 'Archive failed SHA-512 integrity check.' });
      return;
    }

    let inspected;
    try {
      inspected = inspectNpmTarball(tgzBuf);
    } catch (err) {
      res.status(400).json({ code: 'INVALID_ARCHIVE', error: err instanceof Error ? err.message : 'Corrupted tarball.' });
      return;
    }

    const projRoot = resolveProjectPackagesRoot(auth.projectId);
    const installDir = assertContained(projRoot, path.join(projRoot, 'installed', pkg.key));
    const dlPath = assertContained(projRoot, path.join(projRoot, 'downloads', `${pkg.key}-${ver.version}.tgz`));
    fs.mkdirSync(path.dirname(dlPath), { recursive: true });
    fs.writeFileSync(dlPath, tgzBuf, { mode: 0o600 });

    // Atomic swap with rollback backup if extraction fails
    const backupDir = `${installDir}.bak.${Date.now()}`;
    const hadPrev = fs.existsSync(installDir);
    try {
      if (hadPrev) fs.renameSync(installDir, backupDir);
      extractNpmTarballSafely(inspected, installDir);
      if (hadPrev) fs.rmSync(backupDir, { recursive: true, force: true });
    } catch (err) {
      if (fs.existsSync(installDir)) fs.rmSync(installDir, { recursive: true, force: true });
      if (hadPrev && fs.existsSync(backupDir)) fs.renameSync(backupDir, installDir);
      const errMsg = err instanceof Error ? err.message : 'Extraction failed.';
      pushProjectHistory(auth.projectId, {
        packageName: pkg.name,
        action: 'install',
        toVersion: ver.version,
        outcome: 'failed',
        actorId: auth.actorId,
        detail: `Contained installation failure; rolled back project dir: ${errMsg}`,
      });
      persistNow();
      res.status(500).json({ code: 'INSTALL_FAILED', error: errMsg });
      return;
    }

    const now = new Date().toISOString();
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const prev = pkgMap[pkg.key];
    const snapshots = [...(prev?.rollbackSnapshots ?? [])];
    if (prev?.installedAt && prev.version !== ver.version) {
      snapshots.unshift({
        version: prev.version,
        integrity: prev.integrity,
        previousState: prev.state,
        savedAt: now,
        reason: `Pre-update backup before installing ${ver.version}`,
      });
    }

    // STRICT: install NEVER auto-enables
    pkgMap[pkg.key] = {
      name: pkg.name,
      key: pkg.key,
      repositoryId: activeRepos[0]!.id,
      version: ver.version,
      integrity: ver.integrity,
      state: 'INSTALLED_DISABLED',
      enabled: false,
      downloadedAt: prev?.downloadedAt ?? now,
      installedAt: now,
      enabledAt: null,
      disabledAt: now,
      lifecycleScriptsDetected: ver.lifecycleScripts,
      lifecycleScriptsExecuted: false,
      dependencies: ver.dependencies,
      rollbackSnapshots: snapshots.slice(0, 10),
      lastError: null,
      updatedAt: now,
    };
    state.projectPackages[auth.projectId] = pkgMap;
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    pushProjectHistory(auth.projectId, {
      packageName: pkg.name,
      action: prev?.installedAt ? 'update' : 'install',
      fromVersion: prev?.installedAt ? prev.version : null,
      toVersion: ver.version,
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Installed ${pkg.name}@${ver.version} in project storage (DISABLED by default; lifecycle scripts blocked).`,
    });
    persistNow();
    res.status(201).json({ package: pkgMap[pkg.key], closure });
  });

  app.post('/api/studio/projects/:id/packages/:pkgKey/enable', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const rec = pkgMap[sanitizePackageKey(String(req.params.pkgKey))];
    if (!rec || !rec.installedAt) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Installed package not found in this project.' });
      return;
    }
    const now = new Date().toISOString();
    rec.enabled = true;
    rec.state = 'ENABLED';
    rec.enabledAt = now;
    rec.updatedAt = now;
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    pushProjectHistory(auth.projectId, {
      packageName: rec.name,
      action: 'enable',
      toVersion: rec.version,
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Explicitly enabled ${rec.name}@${rec.version} for project "${auth.projectId}".`,
    });
    persistNow();
    res.json({ package: rec });
  });

  app.post('/api/studio/projects/:id/packages/:pkgKey/disable', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const rec = pkgMap[sanitizePackageKey(String(req.params.pkgKey))];
    if (!rec || !rec.installedAt) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Installed package not found in this project.' });
      return;
    }
    const now = new Date().toISOString();
    rec.enabled = false;
    rec.state = 'DISABLED';
    rec.disabledAt = now;
    rec.updatedAt = now;
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    pushProjectHistory(auth.projectId, {
      packageName: rec.name,
      action: 'disable',
      toVersion: rec.version,
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Disabled ${rec.name}@${rec.version} in project "${auth.projectId}".`,
    });
    persistNow();
    res.json({ package: rec });
  });

  app.post('/api/studio/projects/:id/packages/:pkgKey/rollback', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const rec = pkgMap[sanitizePackageKey(String(req.params.pkgKey))];
    if (!rec || rec.rollbackSnapshots.length === 0) {
      res.status(400).json({ code: 'NO_ROLLBACK', error: 'No rollback snapshot available for this package.' });
      return;
    }
    const [snap, ...rest] = rec.rollbackSnapshots;
    const pkg = getPackageByNameOrKey(rec.name);
    if (!pkg) {
      res.status(404).json({ code: 'ARTIFACT_MISSING', error: `Rollback package "${rec.name}" not found.` });
      return;
    }
    if (pkg.visibility === 'private' && !auth.isSuperAdmin && pkg.ownerId !== auth.actorId) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Private package access denied.' });
      return;
    }
    const ver = pkg.versions[snap!.version];
    if (!ver) {
      res.status(404).json({ code: 'ARTIFACT_MISSING', error: `Rollback artifact "${snap!.version}" not found.` });
      return;
    }
    const artifactAbs = resolveArtifactPath(ver.artifactFile);
    if (!fs.existsSync(artifactAbs)) {
      res.status(404).json({ code: 'ARTIFACT_MISSING', error: `Rollback artifact file for "${snap!.version}" is missing.` });
      return;
    }
    const rollbackBuf = fs.readFileSync(artifactAbs);
    if (computeTarballIntegrity(rollbackBuf).integrity !== ver.integrity) {
      res.status(422).json({ code: 'INTEGRITY_MISMATCH', error: 'Rollback archive failed SHA-512 integrity check.' });
      return;
    }
    let inspected;
    try {
      inspected = inspectNpmTarball(rollbackBuf);
    } catch (err) {
      res.status(400).json({ code: 'INVALID_ARCHIVE', error: err instanceof Error ? err.message : 'Corrupted rollback tarball.' });
      return;
    }
    const projRoot = resolveProjectPackagesRoot(auth.projectId);
    const installDir = assertContained(projRoot, path.join(projRoot, 'installed', rec.key));
    const backupDir = `${installDir}.rollback-bak.${Date.now()}`;
    const hadPrev = fs.existsSync(installDir);
    try {
      if (hadPrev) fs.renameSync(installDir, backupDir);
      extractNpmTarballSafely(inspected, installDir);
      if (hadPrev) fs.rmSync(backupDir, { recursive: true, force: true });
    } catch (err) {
      if (fs.existsSync(installDir)) fs.rmSync(installDir, { recursive: true, force: true });
      if (hadPrev && fs.existsSync(backupDir)) fs.renameSync(backupDir, installDir);
      const errMsg = err instanceof Error ? err.message : 'Rollback extraction failed.';
      pushProjectHistory(auth.projectId, {
        packageName: rec.name,
        action: 'rollback',
        fromVersion: rec.version,
        toVersion: ver.version,
        outcome: 'failed',
        actorId: auth.actorId,
        detail: `Contained rollback failure; preserved previous installed files: ${errMsg}`,
      });
      persistNow();
      res.status(500).json({ code: 'ROLLBACK_FAILED', error: errMsg });
      return;
    }

    const fromVer = rec.version;
    rec.version = ver.version;
    rec.integrity = ver.integrity;
    rec.dependencies = ver.dependencies;
    rec.rollbackSnapshots = rest;
    rec.state = 'DISABLED';
    rec.enabled = false;
    rec.updatedAt = new Date().toISOString();
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    pushProjectHistory(auth.projectId, {
      packageName: rec.name,
      action: 'rollback',
      fromVersion: fromVer,
      toVersion: ver.version,
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Rolled back ${rec.name} from ${fromVer} to ${ver.version} (disabled pending verification).`,
    });
    persistNow();
    res.json({ package: rec });
  });

  app.delete('/api/studio/projects/:id/packages/:pkgKey', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:plugins:manage');
    if (!auth) return;
    const pkgMap = state.projectPackages[auth.projectId] ?? {};
    const safeKey = sanitizePackageKey(String(req.params.pkgKey));
    const rec = pkgMap[safeKey];
    if (!rec) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Package not found in this project.' });
      return;
    }
    const projRoot = resolveProjectPackagesRoot(auth.projectId);
    const installDir = assertContained(projRoot, path.join(projRoot, 'installed', safeKey));
    if (fs.existsSync(installDir)) {
      fs.rmSync(installDir, { recursive: true, force: true });
    }
    const prevVersion = rec.version;
    delete pkgMap[safeKey];
    state.projectPackages[auth.projectId] = pkgMap;
    syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    pushProjectHistory(auth.projectId, {
      packageName: rec.name,
      action: 'uninstall',
      fromVersion: prevVersion,
      outcome: 'succeeded',
      actorId: auth.actorId,
      detail: `Uninstalled ${rec.name} from project "${auth.projectId}" only.`,
    });
    persistNow();
    res.json({ ok: true });
  });

  app.get('/api/studio/projects/:id/packages/npmrc', (req: Request, res: Response) => {
    const auth = ensureProjectAuth(req, res, 'projects:read');
    if (!auth) return;
    const projRoot = resolveProjectPackagesRoot(auth.projectId);
    const npmrcPath = assertContained(projRoot, path.join(projRoot, '.npmrc'));
    if (!fs.existsSync(npmrcPath)) {
      syncProjectManifestFiles(auth.projectId, getRegistryBaseUrl(req));
    }
    res.json({
      projectId: auth.projectId,
      npmrc: fs.existsSync(npmrcPath) ? fs.readFileSync(npmrcPath, 'utf8') : '',
      packageJsonPath: `project/${auth.projectId}/packages/package.json`,
      lockfilePath: `project/${auth.projectId}/packages/package-lock.json`,
    });
  });

  const routes = [
    'GET /api/studio/packages/organization',
    'GET /api/studio/packages/settings',
    'PUT /api/studio/packages/settings',
    'GET /api/studio/packages/account',
    'POST /api/studio/packages/account/upload',
    'POST /api/studio/packages/account/import',
    'PATCH /api/studio/packages/account/:pkgKey',
    'POST /api/studio/packages/account/:pkgKey/:version/deprecate',
    'GET /api/studio/packages/account/:pkgKey/:version/download',
    'GET /api/studio/packages/closure/:pkgKey/:version',
    'POST /api/studio/packages/backup',
    'POST /api/studio/packages/restore',
    'GET /api/studio/packages/tokens',
    'POST /api/studio/packages/tokens',
    'DELETE /api/studio/packages/tokens/:tokenId',
    'GET /api/studio/packages/migration/status',
    'POST /api/studio/packages/migration/rollback',
    'POST /api/studio/packages/migration/apply',
    'GET /api/studio/packages/audit',
    'ALL /api/studio/npm/*',
    'GET /api/studio/projects/:id/packages',
    'POST /api/studio/projects/:id/packages/repositories',
    'DELETE /api/studio/projects/:id/packages/repositories/:repoId',
    'POST /api/studio/projects/:id/packages/repositories/:repoId/sync',
    'POST /api/studio/projects/:id/packages/download',
    'POST /api/studio/projects/:id/packages/install',
    'POST /api/studio/projects/:id/packages/:pkgKey/enable',
    'POST /api/studio/projects/:id/packages/:pkgKey/disable',
    'POST /api/studio/projects/:id/packages/:pkgKey/rollback',
    'DELETE /api/studio/projects/:id/packages/:pkgKey',
    'GET /api/studio/projects/:id/packages/npmrc',
  ];

  const purgeProjectData = (projectId: string): boolean => {
    const safeProj = safeId(projectId);
    if (!safeProj) return false;
    let changed = false;
    if (Object.prototype.hasOwnProperty.call(state.repositories, safeProj)) {
      delete state.repositories[safeProj];
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(state.projectPackages, safeProj)) {
      delete state.projectPackages[safeProj];
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(state.projectHistory, safeProj)) {
      delete state.projectHistory[safeProj];
      changed = true;
    }
    const projDir = assertContained(projectsDataDir, path.join(projectsDataDir, safeProj));
    if (fs.existsSync(projDir)) {
      try {
        fs.rmSync(projDir, { recursive: true, force: true });
        changed = true;
      } catch {
        // ignore fs cleanup error
      }
    }
    if (changed) {
      persistNow();
    }
    return changed;
  };

  return { routes, baseDataDir, registryDir, artifactsDir, projectsDataDir, purgeProjectData };
}
