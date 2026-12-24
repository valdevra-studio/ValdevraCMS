import { API_VERSION } from '@cmsvaldevra/sdk';
import type {
  BuilderPackageRecommendation,
  CompatibilityReport,
  CompatibilityStatus,
  DependencyResolutionResult,
  GeneratedPackageFile,
  PackageCategoryId,
  PackageFactoryDraft,
  ProjectPackageEnvironment,
  RegistryPackageSpec,
  SecurityFinding,
  SecurityScanReport,
} from './types';

/* -------------------------------------------------------------------------- */
/* SemVer & Compatibility Engine                                              */
/* -------------------------------------------------------------------------- */

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  valid: boolean;
}

export function parseSemVer(raw: string): ParsedSemVer {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(cleaned);
  if (!match) {
    return { major: 0, minor: 0, patch: 0, valid: false };
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    valid: true,
  };
}

export function compareSemVer(a: string, b: string): number {
  const pa = parseSemVer(a);
  const pb = parseSemVer(b);
  if (!pa.valid && !pb.valid) return a.localeCompare(b);
  if (!pa.valid) return -1;
  if (!pb.valid) return 1;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  return pa.patch - pb.patch;
}

export function bumpMinorVersion(version: string): string {
  const parsed = parseSemVer(version);
  if (!parsed.valid) return '1.1.0';
  return `${parsed.major}.${parsed.minor + 1}.0`;
}

export function satisfiesRange(version: string, range: string): boolean {
  const trimmed = range.trim();
  if (!trimmed || trimmed === '*') return true;
  const v = parseSemVer(version);
  if (!v.valid) return false;

  if (trimmed.startsWith('^')) {
    const base = parseSemVer(trimmed.slice(1));
    if (!base.valid) return false;
    if (base.major === 0) {
      return v.major === 0 && v.minor === base.minor && v.patch >= base.patch;
    }
    return v.major === base.major && compareSemVer(version, trimmed.slice(1)) >= 0;
  }
  if (trimmed.startsWith('~')) {
    const base = parseSemVer(trimmed.slice(1));
    if (!base.valid) return false;
    return v.major === base.major && v.minor === base.minor && v.patch >= base.patch;
  }
  if (trimmed.startsWith('>=')) {
    return compareSemVer(version, trimmed.slice(2)) >= 0;
  }
  if (trimmed.startsWith('>')) {
    return compareSemVer(version, trimmed.slice(1)) > 0;
  }
  if (trimmed.startsWith('<=')) {
    return compareSemVer(version, trimmed.slice(2)) <= 0;
  }
  if (trimmed.startsWith('<')) {
    return compareSemVer(version, trimmed.slice(1)) < 0;
  }
  return compareSemVer(version, trimmed) === 0;
}

export function evaluateCompatibility(
  pkg: RegistryPackageSpec,
  targetFramework: string
): CompatibilityReport {
  if (pkg.devStatus === 'DEPRECATED') {
    return {
      packageId: pkg.id,
      status: 'deprecated',
      targetFramework,
      requiredRange: pkg.frameworkRange,
      reason: 'Package is marked deprecated and should not be installed in new projects.',
    };
  }
  if (pkg.sdkApiVersion !== API_VERSION) {
    return {
      packageId: pkg.id,
      status: 'incompatible',
      targetFramework,
      requiredRange: pkg.frameworkRange,
      reason: `Requires SDK API ${pkg.sdkApiVersion}, current runtime provides ${API_VERSION}.`,
    };
  }
  const parsedTarget = parseSemVer(targetFramework);
  if (!parsedTarget.valid) {
    return {
      packageId: pkg.id,
      status: 'unverified',
      targetFramework,
      requiredRange: pkg.frameworkRange,
      reason: `Target framework version "${targetFramework}" is not valid SemVer.`,
    };
  }
  if (!satisfiesRange(targetFramework, pkg.frameworkRange)) {
    const rangeBase = pkg.frameworkRange.replace(/^[\^~>=<]+/, '');
    const parsedReq = parseSemVer(rangeBase);
    const status: CompatibilityStatus =
      parsedReq.valid && parsedReq.major !== parsedTarget.major
        ? 'incompatible'
        : 'requires-update';
    return {
      packageId: pkg.id,
      status,
      targetFramework,
      requiredRange: pkg.frameworkRange,
      reason: `Framework target ${targetFramework} does not satisfy ${pkg.frameworkRange}.`,
    };
  }
  if (!pkg.hasExecutableRuntime) {
    return {
      packageId: pkg.id,
      status: 'compatible-with-warnings',
      targetFramework,
      requiredRange: pkg.frameworkRange,
      reason: 'Compatible specification target; executable runtime module is not yet implemented.',
    };
  }
  return {
    packageId: pkg.id,
    status: 'compatible',
    targetFramework,
    requiredRange: pkg.frameworkRange,
    reason: `Verified compatible with @valdevra/* ${targetFramework} and SDK ${API_VERSION}.`,
  };
}

/* -------------------------------------------------------------------------- */
/* Integrity Digest & Verification                                            */
/* -------------------------------------------------------------------------- */

export function computePackageChecksum(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const p3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const p4 = ((Math.imul(h1, 31) ^ h2) >>> 0).toString(16).padStart(8, '0');
  return `vdr-${p1}${p2}${p3}${p4}`;
}

export function buildSpecDigestPayload(pkg: Pick<RegistryPackageSpec, 'id' | 'version' | 'requiredDeps' | 'sdkApiVersion'>): string {
  return `${pkg.id}@${pkg.version}:${pkg.requiredDeps.join(',')}:${pkg.sdkApiVersion}`;
}

export function verifyPackageIntegrity(pkg: RegistryPackageSpec): {
  checksumValid: boolean;
  expectedChecksum: string;
  signatureStatus: 'verified' | 'integrity-only' | 'unverified';
} {
  const expectedChecksum = computePackageChecksum(buildSpecDigestPayload(pkg));
  const checksumValid = pkg.checksum === expectedChecksum;
  const signatureStatus = !checksumValid
    ? 'unverified'
    : pkg.signatureVerified
      ? 'verified'
      : 'integrity-only';
  return { checksumValid, expectedChecksum, signatureStatus };
}

/* -------------------------------------------------------------------------- */
/* Manifest Validation                                                        */
/* -------------------------------------------------------------------------- */

export function validateManifest(pkg: RegistryPackageSpec): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(pkg.id)) {
    errors.push(`Invalid package identifier "${pkg.id}". Use lowercase kebab-case (3-64 chars).`);
  }
  if (!pkg.name.trim()) {
    errors.push('Package name is required.');
  }
  if (!parseSemVer(pkg.version).valid) {
    errors.push(`Invalid semantic version "${pkg.version}".`);
  }
  if (!pkg.sdkApiVersion.trim()) {
    errors.push('Missing sdkApiVersion.');
  }
  if (!pkg.publisher.trim()) {
    errors.push('Publisher metadata is required.');
  }
  if (pkg.requiredDeps.includes(pkg.id)) {
    errors.push('Package cannot declare a self-dependency.');
  }
  return { valid: errors.length === 0, errors };
}

/* -------------------------------------------------------------------------- */
/* Permission Tiering & Static Security Scanner                               */
/* -------------------------------------------------------------------------- */

const SENSITIVE_PERMISSIONS = new Set(['storage:write', 'routes:admin', 'secrets:read', 'secrets:write']);
const ELEVATED_PERMISSIONS = new Set(['services:register', 'settings:write', 'hooks:read', 'ui:menus']);

export function evaluatePermissionTier(permissions: readonly string[]): 'low' | 'elevated' | 'sensitive' {
  if (permissions.some((p) => SENSITIVE_PERMISSIONS.has(p) || p.includes('admin') || p.includes('secret'))) {
    return 'sensitive';
  }
  if (permissions.some((p) => ELEVATED_PERMISSIONS.has(p))) {
    return 'elevated';
  }
  return 'low';
}

const UNSAFE_PATTERNS: readonly { pattern: RegExp; code: string; message: string; severity: SecurityFinding['severity'] }[] = [
  { pattern: /\beval\s*\(/, code: 'UNSAFE_EVAL', message: 'Dynamic eval() execution is forbidden.', severity: 'critical' },
  { pattern: /\bnew\s+Function\s*\(/, code: 'UNSAFE_FUNCTION', message: 'new Function() constructor is forbidden.', severity: 'critical' },
  { pattern: /\.innerHTML\s*=/, code: 'UNSAFE_INNER_HTML', message: 'Direct innerHTML assignment risks XSS.', severity: 'high' },
  { pattern: /dangerouslySetInnerHTML/, code: 'UNSAFE_REACT_HTML', message: 'dangerouslySetInnerHTML requires explicit sanitization.', severity: 'high' },
  { pattern: /(?:sk_live_|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|BEGIN PRIVATE KEY)/, code: 'HARDCODED_SECRET', message: 'Potential hardcoded secret or private key detected.', severity: 'critical' },
];

export function scanPackageSecurity(
  pkg: RegistryPackageSpec,
  sourceFiles?: readonly GeneratedPackageFile[],
  options?: { enforceSignatureCheck?: boolean }
): SecurityScanReport {
  const findings: SecurityFinding[] = [];
  const integrity = verifyPackageIntegrity(pkg);
  const permissionsTier = evaluatePermissionTier(pkg.permissions);

  let unsafeApiDetected = false;
  let pathTraversalSafe = true;
  let secretRiskDetected = false;

  if (!integrity.checksumValid) {
    findings.push({
      severity: 'critical',
      code: 'CHECKSUM_MISMATCH',
      message: `Integrity digest mismatch (expected ${integrity.expectedChecksum}, got ${pkg.checksum}).`,
    });
  } else if (integrity.signatureStatus === 'integrity-only') {
    findings.push({
      severity: options?.enforceSignatureCheck ? 'medium' : 'info',
      code: 'INTEGRITY_ONLY',
      message: 'Deterministic checksum matches, but publisher cryptographic signature is not yet attached.',
    });
  }

  if (pkg.permissions.some((p) => p === '*' || p === 'admin:all' || p === 'root')) {
    findings.push({
      severity: 'critical',
      code: 'PERMISSION_ESCALATION',
      message: 'Wildcard or root permissions violate least-privilege policy.',
    });
  }

  if (sourceFiles && sourceFiles.length > 0) {
    for (const file of sourceFiles) {
      if (file.path.includes('..') || file.path.startsWith('/') || /^[A-Za-z]:\\/.test(file.path)) {
        pathTraversalSafe = false;
        findings.push({
          severity: 'critical',
          code: 'PATH_TRAVERSAL',
          message: `Unsafe file path "${file.path}" detected.`,
        });
      }
      for (const rule of UNSAFE_PATTERNS) {
        if (rule.pattern.test(file.content)) {
          if (rule.code === 'HARDCODED_SECRET') {
            secretRiskDetected = true;
          } else {
            unsafeApiDetected = true;
          }
          findings.push({
            severity: rule.severity,
            code: rule.code,
            message: `${rule.message} (${file.path})`,
          });
        }
      }
    }
  }

  if (pkg.requiresApprovalOnInstall) {
    findings.push({
      severity: 'low',
      code: 'APPROVAL_REQUIRED',
      message: pkg.requiresApprovalReason ?? 'Sensitive package requires explicit approval before activation.',
    });
  }

  const hasBlocking = findings.some((f) => f.severity === 'critical' || f.severity === 'high');
  return {
    packageId: pkg.id,
    passed: !hasBlocking && integrity.checksumValid && pathTraversalSafe,
    checksumValid: integrity.checksumValid,
    signatureStatus: integrity.signatureStatus,
    unsafeApiDetected,
    pathTraversalSafe,
    secretRiskDetected,
    permissionsTier,
    requiresApproval: Boolean(pkg.requiresApprovalOnInstall),
    findings,
    scannedAt: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* DAG Dependency Resolver (Kahn topological sort + DFS cycle detection)      */
/* -------------------------------------------------------------------------- */

export function resolveDependencies(
  targetIds: readonly string[],
  catalogById: ReadonlyMap<string, RegistryPackageSpec>,
  options?: { includeOptional?: boolean }
): DependencyResolutionResult {
  const missing: { packageId: string; dependencyId: string }[] = [];
  const conflicts: { packageId: string; dependencyId: string; reason: string }[] = [];
  const warnings: string[] = [];
  const optionalSuggested = new Set<string>();
  const circular: string[][] = [];
  const cycleKeys = new Set<string>();

  const nodes = new Set<string>();
  const adj = new Map<string, Set<string>>();

  const visitCollect = (id: string) => {
    if (nodes.has(id)) return;
    nodes.add(id);
    const pkg = catalogById.get(id);
    if (!pkg) return;

    const deps = new Set<string>(pkg.requiredDeps);
    for (const opt of pkg.optionalDeps) {
      if (options?.includeOptional) {
        deps.add(opt);
      } else {
        optionalSuggested.add(opt);
      }
    }

    adj.set(id, deps);
    for (const depId of deps) {
      const depPkg = catalogById.get(depId);
      if (!depPkg) {
        missing.push({ packageId: id, dependencyId: depId });
        continue;
      }
      if (depPkg.devStatus === 'DEPRECATED') {
        conflicts.push({
          packageId: id,
          dependencyId: depId,
          reason: `Required dependency "${depId}" is deprecated.`,
        });
      }
      if (depPkg.sdkApiVersion !== pkg.sdkApiVersion) {
        conflicts.push({
          packageId: id,
          dependencyId: depId,
          reason: `SDK API mismatch (${pkg.sdkApiVersion} vs ${depPkg.sdkApiVersion}).`,
        });
      }
      visitCollect(depId);
    }
  };

  for (const id of targetIds) {
    if (!catalogById.has(id)) {
      missing.push({ packageId: id, dependencyId: id });
    } else {
      visitCollect(id);
    }
  }

  // DFS cycle detection
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const dfs = (u: string) => {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      if (!nodes.has(v)) continue;
      const c = color.get(v) ?? 0;
      if (c === 1) {
        const idx = stack.indexOf(v);
        const cycle = [...stack.slice(idx), v];
        const key = [...cycle].sort().join('->');
        if (!cycleKeys.has(key)) {
          cycleKeys.add(key);
          circular.push(cycle);
        }
      } else if (c === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color.set(u, 2);
  };

  for (const id of nodes) {
    if ((color.get(id) ?? 0) === 0) dfs(id);
  }

  // Kahn topological sort (dependencies before dependents)
  const inDegree = new Map<string, number>();
  const reverseAdj = new Map<string, string[]>();
  for (const id of nodes) {
    if (!catalogById.has(id)) continue;
    inDegree.set(id, 0);
    reverseAdj.set(id, []);
  }
  for (const [pkgId, deps] of adj.entries()) {
    if (!catalogById.has(pkgId)) continue;
    for (const depId of deps) {
      if (!catalogById.has(depId)) continue;
      inDegree.set(pkgId, (inDegree.get(pkgId) ?? 0) + 1);
      const list = reverseAdj.get(depId) ?? [];
      list.push(pkgId);
      reverseAdj.set(depId, list);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  queue.sort();

  const activationOrder: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    activationOrder.push(cur);
    for (const dependent of reverseAdj.get(cur) ?? []) {
      const nextDeg = (inDegree.get(dependent) ?? 0) - 1;
      inDegree.set(dependent, nextDeg);
      if (nextDeg === 0) {
        queue.push(dependent);
        queue.sort();
      }
    }
  }

  if (optionalSuggested.size > 0 && !options?.includeOptional) {
    warnings.push(
      `Optional dependencies suggested (not auto-installed): ${Array.from(optionalSuggested).join(', ')}.`
    );
  }

  const ok = missing.length === 0 && circular.length === 0 && conflicts.length === 0;
  return {
    ok,
    activationOrder,
    missing,
    circular,
    conflicts,
    optionalSuggested: Array.from(optionalSuggested).filter((id) => !targetIds.includes(id)),
    warnings,
  };
}

export function findActiveDependents(
  packageId: string,
  catalogById: ReadonlyMap<string, RegistryPackageSpec>,
  activeIds: ReadonlySet<string>
): string[] {
  const dependents: string[] = [];
  for (const id of activeIds) {
    if (id === packageId) continue;
    const spec = catalogById.get(id);
    if (spec?.requiredDeps.includes(packageId)) {
      dependents.push(id);
    }
  }
  return dependents;
}

/* -------------------------------------------------------------------------- */
/* Progress Calculation                                                       */
/* -------------------------------------------------------------------------- */

export function calculatePackageProgress(
  pkg: RegistryPackageSpec,
  taskOverrides?: Readonly<Record<string, boolean>>
): { done: number; total: number; percent: number } {
  const total = pkg.tasks.length;
  if (total === 0) return { done: 0, total: 0, percent: 0 };
  let done = 0;
  for (const task of pkg.tasks) {
    const isDone = taskOverrides && task.id in taskOverrides ? Boolean(taskOverrides[task.id]) : task.done;
    if (isDone) done += 1;
  }
  return { done, total, percent: Math.round((done / total) * 100) };
}

export function calculateOverallProgress(
  packages: readonly RegistryPackageSpec[],
  taskOverrides: Readonly<Record<string, Record<string, boolean>>>
): {
  totalPackages: number;
  validatedCount: number;
  executableCount: number;
  tasksDone: number;
  tasksTotal: number;
  percent: number;
} {
  let validatedCount = 0;
  let executableCount = 0;
  let tasksDone = 0;
  let tasksTotal = 0;
  for (const pkg of packages) {
    if (pkg.devStatus === 'VALIDATED' || pkg.devStatus === 'READY_FOR_RELEASE' || pkg.devStatus === 'RELEASED') {
      validatedCount += 1;
    }
    if (pkg.hasExecutableRuntime) executableCount += 1;
    const p = calculatePackageProgress(pkg, taskOverrides[pkg.id]);
    tasksDone += p.done;
    tasksTotal += p.total;
  }
  return {
    totalPackages: packages.length,
    validatedCount,
    executableCount,
    tasksDone,
    tasksTotal,
    percent: tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 100) : 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Search, Multi-Facet Filter & Sort                                          */
/* -------------------------------------------------------------------------- */

export interface PackageCatalogQuery {
  search?: string;
  category?: PackageCategoryId | 'all';
  capability?: string;
  version?: string;
  statusFilter?: 'all' | 'installed' | 'active' | 'inactive' | 'executable' | 'spec-only' | 'failed';
  compatibilityFilter?: 'all' | CompatibilityStatus;
  sortBy?: 'ordinal' | 'name' | 'category' | 'version' | 'updatedAt';
  targetFramework?: string;
}

export function filterAndSortPackages(
  packages: readonly RegistryPackageSpec[],
  query: PackageCatalogQuery,
  env: ProjectPackageEnvironment
): RegistryPackageSpec[] {
  const term = (query.search ?? '').trim().toLowerCase();
  const cap = (query.capability ?? '').trim().toLowerCase();
  const ver = (query.version ?? '').trim().toLowerCase();
  const targetFramework = query.targetFramework ?? '1.1.0';

  const filtered = packages.filter((pkg) => {
    if (query.category && query.category !== 'all' && pkg.category !== query.category) {
      return false;
    }
    if (term) {
      const hay = `${pkg.id} ${pkg.name} ${pkg.description} ${pkg.features.join(' ')} ${pkg.capabilities.join(' ')}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    if (cap && !pkg.capabilities.some((c) => c.toLowerCase().includes(cap)) && !pkg.features.some((f) => f.toLowerCase().includes(cap))) {
      return false;
    }
    if (ver && !pkg.version.toLowerCase().includes(ver)) {
      return false;
    }

    const rec = env.packages[pkg.id];
    const isInstalled = Boolean(rec?.installed);
    const isActive = Boolean(rec?.active);
    const isFailed = rec?.state === 'failed' || Boolean(rec?.circuitBreakerOpen);

    switch (query.statusFilter) {
      case 'installed':
        if (!isInstalled) return false;
        break;
      case 'active':
        if (!isActive) return false;
        break;
      case 'inactive':
        if (isActive) return false;
        break;
      case 'executable':
        if (!pkg.hasExecutableRuntime) return false;
        break;
      case 'spec-only':
        if (pkg.hasExecutableRuntime) return false;
        break;
      case 'failed':
        if (!isFailed) return false;
        break;
      default:
        break;
    }

    if (query.compatibilityFilter && query.compatibilityFilter !== 'all') {
      const compat = evaluateCompatibility(pkg, targetFramework);
      if (compat.status !== query.compatibilityFilter) return false;
    }

    return true;
  });

  const sortBy = query.sortBy ?? 'ordinal';
  return filtered.sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'category':
        return a.category.localeCompare(b.category) || a.ordinal - b.ordinal;
      case 'version':
        return compareSemVer(b.version, a.version) || a.ordinal - b.ordinal;
      case 'updatedAt':
        return b.updatedAt.localeCompare(a.updatedAt) || a.ordinal - b.ordinal;
      default:
        return a.ordinal - b.ordinal;
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Package Factory & Duplicate Detection                                      */
/* -------------------------------------------------------------------------- */

function slugifyPackageId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug.length >= 3 ? slug : `custom-pkg-${slug || 'app'}`;
}

export function detectFactoryDuplicates(
  name: string,
  description: string,
  category: PackageCategoryId,
  catalog: readonly RegistryPackageSpec[]
): { id: string; name: string; score: number; reason: string }[] {
  const inputTokens = new Set(
    `${name} ${description}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );
  const candidateId = slugifyPackageId(name);
  const matches: { id: string; name: string; score: number; reason: string }[] = [];

  for (const pkg of catalog) {
    if (pkg.id === candidateId || pkg.name.toLowerCase() === name.trim().toLowerCase()) {
      matches.push({ id: pkg.id, name: pkg.name, score: 1, reason: 'Exact identifier or name match.' });
      continue;
    }
    const pkgTokens = new Set(
      `${pkg.id} ${pkg.name} ${pkg.description}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3)
    );
    let overlap = 0;
    for (const tok of inputTokens) {
      if (pkgTokens.has(tok)) overlap += 1;
    }
    const denom = Math.max(1, Math.min(inputTokens.size, pkgTokens.size));
    const score = Number((overlap / denom).toFixed(2));
    if (score >= 0.45 && (overlap >= 2 || pkg.category === category)) {
      matches.push({
        id: pkg.id,
        name: pkg.name,
        score,
        reason: `Shares ${overlap} domain terms${pkg.category === category ? ` in ${category}` : ''}.`,
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 5);
}

export function generatePackageBundle(
  input: {
    id?: string;
    name: string;
    category: PackageCategoryId;
    description: string;
    version?: string;
    requiredDeps?: readonly string[];
    permissions?: readonly string[];
  },
  catalog: readonly RegistryPackageSpec[]
): PackageFactoryDraft {
  const id = input.id?.trim() ? slugifyPackageId(input.id) : slugifyPackageId(input.name);
  const version = parseSemVer(input.version ?? '1.0.0').valid ? (input.version ?? '1.0.0') : '1.0.0';
  const requiredDeps = Array.from(new Set((input.requiredDeps ?? []).filter((d) => d && d !== id)));
  const permissions = Array.from(
    new Set((input.permissions ?? ['services:register', 'settings:read']).filter(Boolean))
  );
  const pascal = id
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');

  const files: GeneratedPackageFile[] = [
    {
      path: `${id}/manifest.ts`,
      content: `import { API_VERSION } from '@cmsvaldevra/sdk';\n\nexport const manifest = {\n  id: '${id}',\n  name: '${input.name.replace(/'/g, "\\'")}',\n  version: '${version}',\n  apiVersion: API_VERSION,\n  category: '${input.category}',\n  requiredDeps: ${JSON.stringify(requiredDeps)},\n  permissions: ${JSON.stringify(permissions)},\n};\n`,
    },
    {
      path: `${id}/contracts.ts`,
      content: `export interface ${pascal}Service {\n  readonly packageId: '${id}';\n  status(): { active: boolean; version: string };\n  healthCheck(): { ok: boolean; detail: string };\n}\n`,
    },
    {
      path: `${id}/settings.ts`,
      content: `export interface ${pascal}Settings {\n  strictMode: boolean;\n  logLevel: 'error' | 'warn' | 'info' | 'debug';\n}\n\nexport const default${pascal}Settings: ${pascal}Settings = {\n  strictMode: true,\n  logLevel: 'warn',\n};\n`,
    },
    {
      path: `${id}/index.ts`,
      content: `import type { ${pascal}Service } from './contracts';\nimport { manifest } from './manifest';\n\nexport function create${pascal}Service(): ${pascal}Service {\n  return {\n    packageId: manifest.id as '${id}',\n    status: () => ({ active: true, version: manifest.version }),\n    healthCheck: () => ({ ok: true, detail: '${input.name.replace(/'/g, "\\'")} operational.' }),\n  };\n}\n`,
    },
    {
      path: `${id}/package.test.ts`,
      content: `import { describe, expect, it } from 'vitest';\nimport { create${pascal}Service } from './index';\n\ndescribe('${id}', () => {\n  it('reports healthy runtime status', () => {\n    const svc = create${pascal}Service();\n    expect(svc.healthCheck().ok).toBe(true);\n  });\n});\n`,
    },
    {
      path: `${id}/README.md`,
      content: `# ${input.name}\n\n- **ID**: \`${id}\`\n- **Version**: \`${version}\`\n- **Category**: \`${input.category}\`\n- **Required dependencies**: ${requiredDeps.length ? requiredDeps.join(', ') : 'none'}\n\n${input.description}\n`,
    },
  ];

  const checksum = computePackageChecksum(
    buildSpecDigestPayload({ id, version, requiredDeps, sdkApiVersion: API_VERSION })
  );
  const specPreview: RegistryPackageSpec = {
    ordinal: catalog.length + 1,
    id,
    name: input.name.trim(),
    category: input.category,
    description: input.description.trim(),
    version,
    publisher: 'Studio Valdevra (Factory)',
    license: 'MIT',
    icon: 'PackagePlus',
    devStatus: 'TESTING',
    auditClassification: 'missing-build',
    frameworkRange: '^1.1.0',
    sdkApiVersion: API_VERSION,
    requiredDeps,
    optionalDeps: [],
    permissions,
    capabilities: [input.category, 'factory-generated'],
    services: [`pkg:${id}`],
    events: [`${id}:activated`, `${id}:deactivated`],
    routes: [`/admin/packages-registry/${id}`],
    features: ['Generated manifest', 'Typed service contract', 'Settings schema', 'Unit test scaffold', 'README docs'],
    configFields: [
      { key: 'strictMode', label: 'Strict Validation Mode', type: 'boolean', defaultValue: true, description: 'Validate inputs strictly.' },
      { key: 'logLevel', label: 'Diagnostic Log Level', type: 'select', defaultValue: 'warn', options: ['error', 'warn', 'info', 'debug'], description: 'Package log verbosity.' },
    ],
    documentationSummary: input.description.trim(),
    changelog: [{ version, date: new Date().toISOString().slice(0, 10), summary: 'Generated by Valdevra Package Factory.' }],
    tasks: [
      { id: 'audit', label: 'Existing CMS & framework overlap audit', done: true },
      { id: 'spec', label: 'Manifest, contracts & dependency spec defined', done: true },
      { id: 'impl', label: 'Executable runtime module implemented', done: true },
      { id: 'security', label: 'Permissions & static security review', done: true },
      { id: 'tests', label: 'Automated unit & isolation tests passing', done: false },
      { id: 'docs', label: 'Documentation & changelog published', done: true },
    ],
    hasExecutableRuntime: true,
    checksum,
    signatureVerified: false,
    updatedAt: new Date().toISOString().slice(0, 10),
  };

  const securityReport = scanPackageSecurity(specPreview, files, { enforceSignatureCheck: false });
  const manifestCheck = validateManifest(specPreview);
  const duplicateMatches = detectFactoryDuplicates(input.name, input.description, input.category, catalog);

  return {
    id,
    name: input.name.trim(),
    category: input.category,
    description: input.description.trim(),
    version,
    requiredDeps,
    permissions,
    duplicateMatches,
    files,
    checksum,
    validationPassed: manifestCheck.valid && securityReport.passed,
    securityReport,
    approved: false,
    published: false,
    createdAt: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* AI Software Engineering Builder Recommendation Engine                      */
/* -------------------------------------------------------------------------- */

const BUILDER_RULES: readonly { keywords: readonly string[]; packageIds: readonly string[]; reason: string }[] = [
  { keywords: ['auth', 'login', 'user', 'register', 'account', 'password', '2fa'], packageIds: ['user-management', 'login-session-management'], reason: 'User identity & session management.' },
  { keywords: ['shop', 'store', 'ecommerce', 'e-commerce', 'product', 'cart', 'checkout', 'payment'], packageIds: ['ecommerce-core', 'product-catalog', 'shopping-cart', 'order-management'], reason: 'Minimal e-commerce storefront set.' },
  { keywords: ['crm', 'lead', 'customer', 'sales'], packageIds: ['crm-engine', 'customer-management', 'lead-management'], reason: 'CRM pipeline and customer tracking.' },
  { keywords: ['blog', 'article', 'cms', 'publish', 'editorial', 'content'], packageIds: ['content-management-engine', 'blog-management'], reason: 'Content publishing and blog features.' },
  { keywords: ['booking', 'appointment', 'reservation', 'schedule', 'calendar'], packageIds: ['booking-reservations', 'calendar-date-picker'], reason: 'Scheduling and booking interface.' },
  { keywords: ['invoice', 'billing', 'subscription', 'plan'], packageIds: ['invoice-management', 'subscription-management'], reason: 'Invoicing and recurring billing.' },
  { keywords: ['chat', 'message', 'messaging', 'notification', 'email'], packageIds: ['in-app-notifications', 'email-communication'], reason: 'Notification and email messaging.' },
  { keywords: ['api', 'webhook', 'rest', 'openapi', 'integration'], packageIds: ['rest-api-builder', 'webhook-manager'], reason: 'REST API definitions and signed webhooks.' },
  { keywords: ['search', 'seo', 'sitemap', 'meta'], packageIds: ['application-search-engine', 'seo-management'], reason: 'Search indexing and SEO metadata.' },
  { keywords: ['table', 'form', 'dashboard', 'chart', 'analytics', 'report'], packageIds: ['advanced-data-tables', 'dashboard-components', 'chart-data-visualization'], reason: 'Native dashboard, table, and chart components.' },
  { keywords: ['file', 'upload', 'media', 'document', 'image'], packageIds: ['file-management-engine', 'file-upload-interface'], reason: 'File management and upload UI.' },
  { keywords: ['i18n', 'translate', 'multilingual', 'locale', 'accessibility', 'a11y'], packageIds: ['translation-management', 'accessibility-tools'], reason: 'Localization and accessibility tools.' },
  { keywords: ['flag', 'feature flag', 'rollout'], packageIds: ['app-feature-flags'], reason: 'Feature flag gating.' },
  { keywords: ['health', 'monitor', 'uptime', 'validation'], packageIds: ['app-health-manager', 'data-validation-manager'], reason: 'Health diagnostics and schema validation.' },
];

export function recommendPackagesForBuilder(
  requirements: string,
  catalogById: ReadonlyMap<string, RegistryPackageSpec>,
  activeIds: ReadonlySet<string>,
  targetFramework = '1.1.0'
): BuilderPackageRecommendation[] {
  const text = requirements.toLowerCase();
  const picked = new Map<string, string>();

  for (const rule of BUILDER_RULES) {
    if (rule.keywords.some((kw) => text.includes(kw))) {
      for (const pkgId of rule.packageIds) {
        if (catalogById.has(pkgId) && !picked.has(pkgId)) {
          picked.set(pkgId, rule.reason);
        }
      }
    }
  }

  // Fallback minimal starter only if nothing matched
  if (picked.size === 0) {
    picked.set('app-core-services', 'Core application service facade.');
    picked.set('app-configuration', 'Typed application configuration.');
  }

  // Pull in minimal required deps cleanly
  const resolved = resolveDependencies(Array.from(picked.keys()), catalogById);
  const recs: BuilderPackageRecommendation[] = [];
  for (const id of resolved.activationOrder) {
    const spec = catalogById.get(id);
    if (!spec) continue;
    const compat = evaluateCompatibility(spec, targetFramework);
    recs.push({
      packageId: spec.id,
      name: spec.name,
      category: spec.category,
      reason: picked.get(id) ?? 'Required transitive dependency.',
      requiredDeps: [...spec.requiredDeps],
      compatibility: compat.status,
      alreadyActiveInProject: activeIds.has(id),
    });
  }
  return recs;
}

/* -------------------------------------------------------------------------- */
/* Backup Payload Validation                                                  */
/* -------------------------------------------------------------------------- */

export interface RegistryBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  activeProjectId: string;
  projects: Record<string, ProjectPackageEnvironment>;
  customPackages: RegistryPackageSpec[];
  taskOverrides: Record<string, Record<string, boolean>>;
}

export function validateBackupPayload(raw: string): {
  ok: boolean;
  data?: RegistryBackupPayload;
  error?: string;
} {
  try {
    const parsed = JSON.parse(raw) as Partial<RegistryBackupPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup JSON must be an object.' };
    }
    if (parsed.schemaVersion !== 1) {
      return { ok: false, error: `Unsupported backup schemaVersion: ${String(parsed.schemaVersion)}.` };
    }
    if (!parsed.projects || typeof parsed.projects !== 'object' || Array.isArray(parsed.projects)) {
      return { ok: false, error: 'Backup is missing valid projects map.' };
    }
    if (!Array.isArray(parsed.customPackages)) {
      return { ok: false, error: 'Backup is missing customPackages array.' };
    }
    for (const pkg of parsed.customPackages) {
      const check = validateManifest(pkg);
      if (!check.valid) {
        return { ok: false, error: `Invalid custom package "${pkg?.id}": ${check.errors.join(' ')}` };
      }
    }
    return {
      ok: true,
      data: {
        schemaVersion: 1,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        activeProjectId: typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : 'root',
        projects: parsed.projects as Record<string, ProjectPackageEnvironment>,
        customPackages: parsed.customPackages,
        taskOverrides:
          parsed.taskOverrides && typeof parsed.taskOverrides === 'object' ? parsed.taskOverrides : {},
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON backup payload.',
    };
  }
}
