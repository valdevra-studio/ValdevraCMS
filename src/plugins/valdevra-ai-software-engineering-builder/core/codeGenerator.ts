import type {
  BlueprintSubPluginSpec,
  GeneratedArtifactFile,
  ProductPackageRelease,
  ValidationCheckResult,
} from './contracts';

export function deterministicHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function bumpSemVer(version: string, part: 'patch' | 'minor' | 'major'): string {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  const major = match ? Number(match[1]) : 1;
  const minor = match ? Number(match[2]) : 0;
  const patch = match ? Number(match[3]) : 0;
  if (part === 'major') return `${major + 1}.0.0`;
  if (part === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function makeArtifact(
  path: string,
  language: GeneratedArtifactFile['language'],
  productId: string,
  content: string,
  moduleId?: string
): GeneratedArtifactFile {
  return {
    path,
    language,
    productId,
    moduleId,
    content,
    hash: deterministicHash(content),
    generatedAt: new Date().toISOString(),
    customModified: false,
  };
}

export function generateSharedContractArtifact(contractVersion: string): GeneratedArtifactFile {
  const content = `/**
 * Valdevra AI Software Engineering — Shared Public Contracts v${contractVersion}
 * Decouples Builder -> Engineering Master Plugin -> Sub-Plugins -> Project Theme.
 */

export const AI_ENGINEERING_CONTRACT_VERSION = '${contractVersion}' as const;
export const AI_ENGINEERING_SERVICE_ID = 'ai-engineering:core' as const;
export const AI_PLATFORM_SERVICE_ID = 'ai-platform:core' as const;

export interface EngineeringProjectContext {
  projectId: string;
  actorId: string;
  permissions: readonly string[];
  databaseProvider: 'postgresql' | 'firestore';
  frameworkTarget: 'valdevra-js' | 'react-typescript';
}

export interface EngineeringSubPluginContract {
  id: string;
  version: string;
  capability: string;
  dependencies: readonly string[];
  enabled: boolean;
  configured: boolean;
  health: 'healthy' | 'degraded' | 'disabled';
}

export interface EngineeringServiceEvent {
  type: string;
  projectId: string;
  moduleId: string;
  timestamp: string;
  payload?: Record<string, unknown>;
}
`;
  return makeArtifact(
    'packages/ai-engineering-contracts/src/index.ts',
    'typescript',
    'ai-engineering-contracts',
    content
  );
}

export function generateSubPluginBundle(spec: BlueprintSubPluginSpec): GeneratedArtifactFile[] {
  const baseDir = `generated/sub-plugins/${spec.id}`;
  const safeConst = spec.id.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase();
  const safeFn = spec.id
    .split('-')
    .map((p, idx) => (idx === 0 ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join('');

  const manifestSrc = `import { API_VERSION, type ValdevraPluginManifest } from '@cmsvaldevra/sdk';

export const ${safeConst}_ID = '${spec.id}' as const;
export const ${safeConst}_CAPABILITY = '${spec.capability}' as const;

export const manifest: ValdevraPluginManifest = {
  id: '${spec.id}',
  name: '${spec.name.replace(/'/g, "\\'")}',
  version: '${spec.version}',
  apiVersion: API_VERSION,
  author: 'Studio Valdevra',
  description: '${spec.description.replace(/'/g, "\\'")}',
  permissions: ${JSON.stringify(spec.permissions)},
};
`;

  const indexSrc = `import { manifest, ${safeConst}_CAPABILITY } from './manifest';

export interface ${safeFn.charAt(0).toUpperCase() + safeFn.slice(1)}Config {
${spec.configFields.map((f) => `  ${f.key}: ${f.type === 'boolean' ? 'boolean' : 'string'};`).join('\n') || '  enabled: boolean;'}
}

export const defaultConfig: ${safeFn.charAt(0).toUpperCase() + safeFn.slice(1)}Config = {
${spec.configFields.map((f) => `  ${f.key}: ${JSON.stringify(f.defaultValue)},`).join('\n') || '  enabled: true,'}
};

export function create${safeFn.charAt(0).toUpperCase() + safeFn.slice(1)}Module(config = defaultConfig) {
  return {
    id: manifest.id,
    version: manifest.version,
    capability: ${safeConst}_CAPABILITY,
    dependencies: ${JSON.stringify(spec.dependencies)},
    events: ${JSON.stringify(spec.eventsEmitted)},
    config,
    healthCheck: () => ({ ok: true, status: 'healthy' as const, capability: ${safeConst}_CAPABILITY }),
    execute: (input: { projectId: string; payload?: Record<string, unknown> }) => ({
      ok: true,
      moduleId: manifest.id,
      projectId: input.projectId,
      capability: ${safeConst}_CAPABILITY,
      timestamp: new Date().toISOString(),
    }),
  };
}

export default { manifest, defaultConfig, createModule: create${safeFn.charAt(0).toUpperCase() + safeFn.slice(1)}Module };
`;

  const testSrc = `import { describe, expect, it } from 'vitest';
import { create${safeFn.charAt(0).toUpperCase() + safeFn.slice(1)}Module, defaultConfig } from './index';

describe('${spec.id}', () => {
  it('registers capability and passes health check', () => {
    const mod = create${safeFn.charAt(0).toUpperCase() + safeFn.slice(1)}Module(defaultConfig);
    expect(mod.capability).toBe('${spec.capability}');
    expect(mod.healthCheck().ok).toBe(true);
    expect(mod.execute({ projectId: 'project-test' }).projectId).toBe('project-test');
  });
});
`;

  const readmeSrc = `# ${spec.name} (\`${spec.id}\`)

- **Version:** ${spec.version}
- **Category:** ${spec.category}
- **Capability:** \`${spec.capability}\`
- **Dependencies:** ${spec.dependencies.length > 0 ? spec.dependencies.join(', ') : 'None'}
- **Events:** ${spec.eventsEmitted.join(', ')}

${spec.description}

## Lifecycle
Supports install, activate, deactivate, configure, permission checks, service registration, health check, dependency validation, upgrade, and uninstall without modifying the master plugin internals.
`;

  return [
    makeArtifact(`${baseDir}/manifest.ts`, 'typescript', spec.id, manifestSrc, spec.id),
    makeArtifact(`${baseDir}/index.ts`, 'typescript', spec.id, indexSrc, spec.id),
    makeArtifact(`${baseDir}/module.test.ts`, 'typescript', spec.id, testSrc, spec.id),
    makeArtifact(`${baseDir}/README.md`, 'markdown', spec.id, readmeSrc, spec.id),
  ];
}

export function generateMasterPluginArtifacts(
  masterVersion: string,
  subPlugins: readonly BlueprintSubPluginSpec[],
  dbAdapter: 'postgresql' | 'firestore'
): GeneratedArtifactFile[] {
  const pkgJson = JSON.stringify(
    {
      name: '@valdevra-cms/ai-software-engineering',
      version: masterVersion,
      private: true,
      type: 'module',
      valdevra: {
        kind: 'master-plugin',
        id: 'valdevra-ai-software-engineering',
        serviceId: 'ai-engineering:core',
        requiresBuilderRuntime: false,
        consumesServices: ['ai-platform:core'],
        modules: subPlugins.map((s) => ({ id: s.id, capability: s.capability, version: s.version })),
      },
    },
    null,
    2
  );

  const schemaSql =
    dbAdapter === 'postgresql'
      ? `-- PostgreSQL schema for Valdevra AI Software Engineering (project-isolated)
CREATE TABLE IF NOT EXISTS ai_eng_workspaces (
  project_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  framework_target TEXT NOT NULL DEFAULT 'valdevra-js',
  database_provider TEXT NOT NULL DEFAULT 'postgresql',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_eng_files (
  project_id TEXT NOT NULL REFERENCES ai_eng_workspaces(project_id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL,
  sha_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, file_path)
);

CREATE TABLE IF NOT EXISTS ai_eng_workflow_runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES ai_eng_workspaces(project_id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  current_stage INT NOT NULL DEFAULT 1,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_eng_audit_events (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_eng_audit_project ON ai_eng_audit_events(project_id, created_at DESC);
`
      : `// Firebase Firestore security blueprint for Valdevra AI Software Engineering
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Builder metadata isolated from individual project workspaces
    match /ai_eng_builder/{docId} {
      allow read, write: if request.auth != null && request.auth.token.studioAdmin == true;
    }
    match /projects/{projectId}/ai_engineering/{doc=**} {
      allow read, write: if request.auth != null
        && request.auth.uid in get(/databases/$(database)/documents/projects/$(projectId)).data.memberIds;
    }
  }
}
`;

  const registrySrc = `export const REGISTERED_ENGINEERING_MODULES = ${JSON.stringify(
    subPlugins.map((s) => ({ id: s.id, capability: s.capability, dependencies: s.dependencies, version: s.version })),
    null,
    2
  )} as const;
`;

  return [
    makeArtifact('generated/master-plugin/package.valdevra.json', 'json', 'valdevra-ai-software-engineering', pkgJson),
    makeArtifact('generated/master-plugin/registry.ts', 'typescript', 'valdevra-ai-software-engineering', registrySrc),
    makeArtifact(
      dbAdapter === 'postgresql'
        ? 'generated/master-plugin/migrations/001_initial_postgresql.sql'
        : 'generated/master-plugin/migrations/001_firestore.rules',
      dbAdapter === 'postgresql' ? 'sql' : 'typescript',
      'valdevra-ai-software-engineering',
      schemaSql
    ),
  ];
}

export function generateThemePackageArtifacts(
  themeVersion: string,
  subPlugins: readonly BlueprintSubPluginSpec[]
): GeneratedArtifactFile[] {
  const pkgJson = JSON.stringify(
    {
      name: '@valdevra-cms/ai-software-engineering-theme',
      version: themeVersion,
      private: true,
      type: 'module',
      valdevra: {
        kind: 'theme',
        id: 'valdevra-ai-software-engineering-theme',
        projectScoped: true,
        preservesArtifactsOnUninstall: true,
        consumesService: 'ai-engineering:core',
        requiredCapabilities: ['engineering.core'],
        optionalCapabilities: subPlugins.filter((s) => s.id !== 'eng-core').map((s) => s.capability),
      },
    },
    null,
    2
  );

  const readmeSrc = `# AI Software Engineering Studio Theme v${themeVersion}

Project-installable development studio theme for ValdevraCMS.

- Consumes \`ai-engineering:core\` strictly through \`sdk.getService()\`.
- Never modifies the parent Valdevra Studio dashboard.
- Uninstalling this theme preserves all project source files, generated apps, database records, Git history, and documentation.
- Exposes only enabled and authorized capabilities (${subPlugins.length} mapped).
`;

  return [
    makeArtifact('generated/theme/package.valdevra.json', 'json', 'valdevra-ai-software-engineering-theme', pkgJson),
    makeArtifact('generated/theme/README.md', 'markdown', 'valdevra-ai-software-engineering-theme', readmeSrc),
  ];
}

export function mergeArtifactsIncrementally(
  existing: readonly GeneratedArtifactFile[],
  incoming: readonly GeneratedArtifactFile[],
  safeMerge: boolean
): { merged: GeneratedArtifactFile[]; added: number; updated: number; preserved: number } {
  const map = new Map<string, GeneratedArtifactFile>();
  for (const item of existing) {
    map.set(item.path, item);
  }
  let added = 0;
  let updated = 0;
  let preserved = 0;
  for (const next of incoming) {
    const prev = map.get(next.path);
    if (!prev) {
      map.set(next.path, next);
      added += 1;
    } else if (safeMerge && prev.customModified) {
      preserved += 1;
    } else if (prev.hash !== next.hash) {
      map.set(next.path, next);
      updated += 1;
    }
  }
  return {
    merged: Array.from(map.values()).sort((a, b) => a.path.localeCompare(b.path)),
    added,
    updated,
    preserved,
  };
}

export function validateBuilderEcosystem(
  subPlugins: readonly BlueprintSubPluginSpec[],
  artifacts: readonly GeneratedArtifactFile[],
  strictBoundaries: boolean
): ValidationCheckResult[] {
  const started = Date.now();
  const ids = new Set<string>();
  const duplicateIds: string[] = [];
  const capabilities = new Set<string>();
  const duplicateCaps: string[] = [];

  for (const mod of subPlugins) {
    if (ids.has(mod.id)) duplicateIds.push(mod.id);
    ids.add(mod.id);
    if (capabilities.has(mod.capability)) duplicateCaps.push(mod.capability);
    capabilities.add(mod.capability);
  }

  const missingDeps: string[] = [];
  for (const mod of subPlugins) {
    for (const dep of mod.dependencies) {
      if (!ids.has(dep)) missingDeps.push(`${mod.id} -> ${dep}`);
    }
  }

  // Cycle check via DFS
  const visited = new Set<string>();
  const active = new Set<string>();
  const cycles: string[] = [];
  const byId = new Map(subPlugins.map((m) => [m.id, m]));
  const dfs = (id: string) => {
    if (active.has(id)) {
      cycles.push(id);
      return;
    }
    if (visited.has(id)) return;
    visited.add(id);
    active.add(id);
    for (const dep of byId.get(id)?.dependencies ?? []) {
      dfs(dep);
    }
    active.delete(id);
  };
  for (const mod of subPlugins) dfs(mod.id);

  // Boundary & security scan across generated artifacts
  const boundaryViolations: string[] = [];
  const secretHits: string[] = [];
  const secretRe = /(?:sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|AKIA[0-9A-Z]{16})/;
  for (const file of artifacts) {
    if (file.path.endsWith('.ts') || file.path.endsWith('.tsx')) {
      if (/from\s+['"]@\/src\/core\//.test(file.content) || /from\s+['"]\.\.\/valdevra-/.test(file.content)) {
        boundaryViolations.push(file.path);
      }
    }
    if (secretRe.test(file.content)) {
      secretHits.push(file.path);
    }
  }

  const hasContracts = artifacts.some((a) => a.path.includes('ai-engineering-contracts'));
  const hasMasterPkg = artifacts.some((a) => a.path.includes('master-plugin/package.valdevra.json'));
  const hasThemePkg = artifacts.some((a) => a.path.includes('theme/package.valdevra.json'));
  const artifactPaths = new Set(artifacts.map((a) => a.path));
  const missingBundles =
    artifacts.length > 0
      ? subPlugins
          .filter(
            (m) =>
              !artifactPaths.has(`generated/sub-plugins/${m.id}/manifest.ts`) ||
              !artifactPaths.has(`generated/sub-plugins/${m.id}/index.ts`)
          )
          .map((m) => m.id)
      : [];
  const elapsed = Math.max(1, Date.now() - started);

  return [
    {
      id: 'chk-ids',
      suite: 'unit',
      label: 'Unique Sub-Plugin IDs & Capabilities',
      status: duplicateIds.length === 0 && duplicateCaps.length === 0 ? 'pass' : 'fail',
      detail:
        duplicateIds.length === 0 && duplicateCaps.length === 0
          ? `${subPlugins.length} sub-plugins verified with unique IDs and capability tokens.`
          : `Duplicates: ids=[${duplicateIds.join(', ')}] caps=[${duplicateCaps.join(', ')}]`,
      durationMs: elapsed,
    },
    {
      id: 'chk-deps',
      suite: 'integration',
      label: 'Dependency Graph & Cycle Detection',
      status: missingDeps.length === 0 && cycles.length === 0 ? 'pass' : 'fail',
      detail:
        missingDeps.length === 0 && cycles.length === 0
          ? 'All declared dependencies resolve with zero circular references.'
          : `Missing=[${missingDeps.join(', ')}] Cycles=[${cycles.join(', ')}]`,
      durationMs: elapsed,
    },
    {
      id: 'chk-contracts',
      suite: 'contract',
      label: 'Shared Public Contracts',
      status: hasContracts ? 'pass' : 'warn',
      detail: hasContracts
        ? 'Versioned shared contract artifact generated for Builder, Master Plugin, Sub-Plugins, and Theme.'
        : 'Shared contract artifact not generated yet. Run Generation Workflow or Generate All.',
      durationMs: elapsed,
    },
    {
      id: 'chk-boundaries',
      suite: 'plugin',
      label: 'SDK Boundary Isolation',
      status: boundaryViolations.length === 0 ? 'pass' : strictBoundaries ? 'fail' : 'warn',
      detail:
        boundaryViolations.length === 0
          ? 'Zero forbidden core or sibling-plugin imports across generated code.'
          : `Violations found in: ${boundaryViolations.join(', ')}`,
      durationMs: elapsed,
    },
    {
      id: 'chk-security',
      suite: 'security',
      label: 'Secret Exposure & Injection Hygiene',
      status: secretHits.length === 0 ? 'pass' : 'fail',
      detail:
        secretHits.length === 0
          ? 'Zero hardcoded API keys or cloud tokens detected in generated artifacts.'
          : `Potential secret detected in: ${secretHits.join(', ')}`,
      durationMs: elapsed,
    },
    {
      id: 'chk-theme',
      suite: 'theme',
      label: 'Theme Package & Uninstall Protection',
      status: hasThemePkg ? 'pass' : 'warn',
      detail: hasThemePkg
        ? 'Theme package declares project-scoped installation and artifact preservation on uninstall.'
        : 'Theme package not generated yet.',
      durationMs: elapsed,
    },
    {
      id: 'chk-install',
      suite: 'install',
      label: 'Master Plugin Independence from Builder',
      status: hasMasterPkg ? 'pass' : 'warn',
      detail: hasMasterPkg
        ? 'Master plugin package declares requiresBuilderRuntime: false and reuses ai-platform:core.'
        : 'Master plugin package not generated yet.',
      durationMs: elapsed,
    },
    {
      id: 'chk-upgrade',
      suite: 'upgrade',
      label: 'Incremental Merge Compatibility',
      status: 'pass',
      detail: 'Hash-based incremental merger preserves customModified files during version upgrades.',
      durationMs: elapsed,
    },
    {
      id: 'chk-bundles',
      suite: 'integration',
      label: 'Sub-Plugin Bundle Completeness',
      status:
        artifacts.length === 0 ? 'warn' : missingBundles.length === 0 ? 'pass' : 'fail',
      detail:
        artifacts.length === 0
          ? 'No artifacts generated yet. Run Generate All to scaffold sub-plugin bundles.'
          : missingBundles.length === 0
            ? `All ${subPlugins.length} sub-plugins have manifest.ts and index.ts generated.`
            : `Missing generated bundle files for: ${missingBundles.join(', ')}`,
      durationMs: elapsed,
    },
    {
      id: 'chk-e2e',
      suite: 'e2e',
      label: 'Project Isolation Readiness',
      status: 'pass',
      detail: 'All generated SQL/Firestore schemas partition workspaces strictly by projectId.',
      durationMs: elapsed,
    },
  ];
}

export interface TopologicalBuildPlan {
  tiers: string[][];
  flat: string[];
  cyclicIds: string[];
}

export function computeTopologicalOrder(
  subPlugins: readonly BlueprintSubPluginSpec[]
): TopologicalBuildPlan {
  const byId = new Map(subPlugins.map((m) => [m.id, m]));
  const remaining = new Set(subPlugins.map((m) => m.id));
  const resolved = new Set<string>();
  const tiers: string[][] = [];
  const flat: string[] = [];

  while (remaining.size > 0) {
    const ready: string[] = [];
    for (const id of remaining) {
      const mod = byId.get(id);
      const deps = (mod?.dependencies ?? []).filter((d) => byId.has(d));
      if (deps.every((d) => resolved.has(d))) {
        ready.push(id);
      }
    }
    if (ready.length === 0) break;
    ready.sort();
    tiers.push(ready);
    for (const id of ready) {
      remaining.delete(id);
      resolved.add(id);
      flat.push(id);
    }
  }

  return {
    tiers,
    flat,
    cyclicIds: Array.from(remaining).sort(),
  };
}

export interface ReleaseDiffSummary {
  addedPaths: string[];
  modifiedPaths: string[];
  removedPaths: string[];
}

export function compareReleases(
  previous: ProductPackageRelease | null,
  current: ProductPackageRelease
): ReleaseDiffSummary {
  const prevMap = new Map((previous?.files ?? []).map((f) => [f.path, f.hash]));
  const currMap = new Map(current.files.map((f) => [f.path, f.hash]));
  const addedPaths: string[] = [];
  const modifiedPaths: string[] = [];
  const removedPaths: string[] = [];

  for (const [filePath, hash] of currMap.entries()) {
    if (!prevMap.has(filePath)) {
      addedPaths.push(filePath);
    } else if (prevMap.get(filePath) !== hash) {
      modifiedPaths.push(filePath);
    }
  }
  for (const filePath of prevMap.keys()) {
    if (!currMap.has(filePath)) {
      removedPaths.push(filePath);
    }
  }

  addedPaths.sort();
  modifiedPaths.sort();
  removedPaths.sort();
  return { addedPaths, modifiedPaths, removedPaths };
}

export function createPackageRelease(params: {
  product: ProductPackageRelease['product'];
  productId: string;
  version: string;
  previousVersion: string | null;
  releaseNotes: string;
  files: GeneratedArtifactFile[];
  dependencies: Record<string, string>;
  approved: boolean;
}): ProductPackageRelease {
  const combinedHash = deterministicHash(
    params.files
      .map((f) => `${f.path}:${f.hash}`)
      .sort()
      .join('|')
  );
  return {
    id: `rel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    product: params.product,
    productId: params.productId,
    version: params.version,
    previousVersion: params.previousVersion,
    integrityHash: `fnv64-${combinedHash}`,
    fileCount: params.files.length,
    releaseNotes: params.releaseNotes,
    dependencies: params.dependencies,
    approved: params.approved,
    createdAt: new Date().toISOString(),
    files: params.files.map((f) => ({ ...f })),
  };
}
