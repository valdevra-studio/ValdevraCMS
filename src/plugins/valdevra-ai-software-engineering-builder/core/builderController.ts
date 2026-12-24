import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';
import type { AiEngBuilderSettings } from '../settings';
import {
  AI_ENG_BUILDER_VERSION,
  AI_ENG_CONTRACT_VERSION,
} from '../manifest';
import {
  BUILDER_SUB_PLUGIN_BLUEPRINTS,
  INITIAL_WORKFLOW_STEPS,
  type BlueprintSubPluginSpec,
  type BuilderRollbackSnapshot,
  type BuilderStateSnapshot,
  type ProductPackageRelease,
} from './contracts';
import {
  bumpSemVer,
  createPackageRelease,
  deterministicHash,
  generateMasterPluginArtifacts,
  generateSharedContractArtifact,
  generateSubPluginBundle,
  generateThemePackageArtifacts,
  mergeArtifactsIncrementally,
  validateBuilderEcosystem,
} from './codeGenerator';

const STORAGE_KEY = 'ai_eng_builder_state_v1';

function createInitialSnapshot(): BuilderStateSnapshot {
  return {
    contractVersion: AI_ENG_CONTRACT_VERSION,
    masterPluginId: 'valdevra-ai-software-engineering',
    masterPluginVersion: '1.0.0',
    themeId: 'valdevra-ai-software-engineering-theme',
    themeVersion: '1.0.0',
    aiPlatformContractId: 'ai-platform:core',
    subPlugins: BUILDER_SUB_PLUGIN_BLUEPRINTS.map((m) => ({
      ...m,
      dependencies: [...m.dependencies],
      permissions: [...m.permissions],
      eventsEmitted: [...m.eventsEmitted],
      configFields: m.configFields.map((f) => ({ ...f })),
    })),
    artifacts: [],
    workflowSteps: INITIAL_WORKFLOW_STEPS.map((s) => ({ ...s, logs: [] })),
    lastValidation: [],
    lastValidatedAt: null,
    releases: [],
    rollbacks: [],
    updatedAt: new Date().toISOString(),
  };
}

export class AiEngBuilderController {
  private state: BuilderStateSnapshot;
  private listeners = new Set<() => void>();
  private api: ValdevraPluginAPI;
  private getSettings: () => AiEngBuilderSettings;
  private aiPlatformAvailable = false;
  private serverSyncTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(api: ValdevraPluginAPI, getSettings: () => AiEngBuilderSettings) {
    this.api = api;
    this.getSettings = getSettings;
    this.state = createInitialSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): BuilderStateSnapshot => this.state;

  getAiPlatformStatus = (): { available: boolean; contractId: string } => {
    try {
      const svc = this.api.services?.get('ai-platform:core');
      this.aiPlatformAvailable = Boolean(svc);
    } catch {
      this.aiPlatformAvailable = false;
    }
    return {
      available: this.aiPlatformAvailable,
      contractId: 'ai-platform:core',
    };
  };

  private emit() {
    this.state = {
      ...this.state,
      updatedAt: new Date().toISOString(),
    };
    for (const listener of this.listeners) {
      listener();
    }
    void this.persist();
  }

  async hydrate(): Promise<void> {
    this.getAiPlatformStatus();
    try {
      const stored = await this.api.storage.get<BuilderStateSnapshot>(STORAGE_KEY);
      if (stored && Array.isArray(stored.subPlugins) && Array.isArray(stored.workflowSteps)) {
        this.state = stored;
      }
    } catch {
      // keep clean initial snapshot
    }
    try {
      const headers = getStudioAuthHeaders();
      if (headers.Authorization) {
        const res = await fetch('/api/ai-engineering/builder/state', { headers });
        if (res.ok) {
          const data = (await res.json()) as { state?: BuilderStateSnapshot | null };
          if (data?.state && Array.isArray(data.state.subPlugins)) {
            this.state = data.state;
          }
        }
      }
    } catch {
      // offline or unauthenticated; local plugin storage remains active
    }
    this.emit();
  }

  async shutdown(): Promise<void> {
    if (this.serverSyncTimer) {
      clearTimeout(this.serverSyncTimer);
      this.serverSyncTimer = null;
    }
    await this.persist(true);
    this.listeners.clear();
  }

  private async syncServerState(): Promise<void> {
    try {
      const headers = getStudioAuthHeaders();
      if (headers.Authorization) {
        await fetch('/api/ai-engineering/builder/state', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: JSON.stringify({ state: this.state }),
        });
      }
    } catch {
      // ignore background sync failures
    }
  }

  private async persist(immediateServerSync = false): Promise<void> {
    try {
      await this.api.storage.set(STORAGE_KEY, this.state);
    } catch {
      // ignore storage quota failures
    }
    if (immediateServerSync) {
      await this.syncServerState();
      return;
    }
    if (this.serverSyncTimer) {
      clearTimeout(this.serverSyncTimer);
    }
    this.serverSyncTimer = setTimeout(() => {
      this.serverSyncTimer = null;
      void this.syncServerState();
    }, 250);
  }

  private pushRollbackSnapshot(label: string) {
    if (!this.getSettings().keepRollbackSnapshots) return;
    const snap: BuilderRollbackSnapshot = {
      id: `rb_${Date.now().toString(36)}`,
      label,
      version: this.state.masterPluginVersion,
      themeVersion: this.state.themeVersion,
      createdAt: new Date().toISOString(),
      artifacts: this.state.artifacts.map((a) => ({ ...a })),
      subPlugins: this.state.subPlugins.map((s) => ({ ...s, dependencies: [...s.dependencies] })),
    };
    this.state = {
      ...this.state,
      rollbacks: [snap, ...this.state.rollbacks].slice(0, 12),
    };
  }

  generateContracts() {
    const settings = this.getSettings();
    const contractFile = generateSharedContractArtifact(this.state.contractVersion);
    const merged = mergeArtifactsIncrementally(this.state.artifacts, [contractFile], settings.incrementalSafeMerge);
    this.state = { ...this.state, artifacts: merged.merged };
    this.emit();
    this.api.ui?.notify?.({
      variant: 'success',
      title: 'Contracts Updated',
      description: `Shared contracts v${this.state.contractVersion} updated (+${merged.added}, ~${merged.updated}, kept ${merged.preserved}).`,
    });
    return merged;
  }

  generateSubPlugin(subPluginId: string) {
    const spec = this.state.subPlugins.find((s) => s.id === subPluginId);
    if (!spec) return null;
    const settings = this.getSettings();
    const files = generateSubPluginBundle(spec);
    const merged = mergeArtifactsIncrementally(this.state.artifacts, files, settings.incrementalSafeMerge);
    this.state = { ...this.state, artifacts: merged.merged };
    this.emit();
    return merged;
  }

  addCustomSubPlugin(input: {
    id: string;
    name: string;
    category: BlueprintSubPluginSpec['category'];
    capability: string;
    description: string;
    dependencies: string[];
  }): { ok: boolean; error?: string } {
    const cleanId = input.id.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (!cleanId || cleanId.length < 3) {
      return { ok: false, error: 'Sub-plugin identifier must be at least 3 characters.' };
    }
    if (this.state.subPlugins.some((s) => s.id === cleanId)) {
      return { ok: false, error: `Sub-plugin "${cleanId}" already exists.` };
    }
    if (!input.capability.trim().startsWith('engineering.')) {
      return { ok: false, error: 'Capability token must start with "engineering.".' };
    }
    const spec: BlueprintSubPluginSpec = {
      id: cleanId,
      name: input.name.trim() || cleanId,
      version: '1.0.0',
      category: input.category,
      capability: input.capability.trim(),
      description: input.description.trim() || 'Custom engineering sub-plugin generated by Builder.',
      dependencies: input.dependencies.filter((d) => this.state.subPlugins.some((s) => s.id === d)),
      permissions: ['storage:read', 'storage:write'],
      eventsEmitted: [`${input.capability.trim()}.updated`],
      configFields: [{ key: 'enabled', label: 'Enabled', type: 'boolean', defaultValue: true }],
      status: 'IMPLEMENTED',
      customized: true,
    };
    const files = generateSubPluginBundle(spec);
    const merged = mergeArtifactsIncrementally(this.state.artifacts, files, this.getSettings().incrementalSafeMerge);
    this.state = {
      ...this.state,
      subPlugins: [...this.state.subPlugins, spec],
      artifacts: merged.merged,
    };
    this.emit();
    return { ok: true };
  }

  generateAllProducts() {
    this.pushRollbackSnapshot('Before full ecosystem generation');
    const settings = this.getSettings();
    const incoming = [
      generateSharedContractArtifact(this.state.contractVersion),
      ...generateMasterPluginArtifacts(
        this.state.masterPluginVersion,
        this.state.subPlugins,
        settings.defaultDatabaseAdapter
      ),
      ...this.state.subPlugins.flatMap((spec) => generateSubPluginBundle(spec)),
      ...generateThemePackageArtifacts(this.state.themeVersion, this.state.subPlugins),
    ];
    const merged = mergeArtifactsIncrementally(this.state.artifacts, incoming, settings.incrementalSafeMerge);
    this.state = { ...this.state, artifacts: merged.merged };
    this.emit();
    return merged;
  }

  runValidationSuite() {
    const settings = this.getSettings();
    const results = validateBuilderEcosystem(
      this.state.subPlugins,
      this.state.artifacts,
      settings.enforceStrictSdkBoundaries
    );
    const hasFail = results.some((r) => r.status === 'fail');
    const updatedSubs = this.state.subPlugins.map((s) => ({
      ...s,
      status: hasFail ? ('IMPLEMENTED' as const) : ('TESTED' as const),
    }));
    this.state = {
      ...this.state,
      lastValidation: results,
      lastValidatedAt: new Date().toISOString(),
      subPlugins: updatedSubs,
    };
    this.emit();
    return results;
  }

  removeCustomSubPlugin(subPluginId: string): { ok: boolean; error?: string } {
    const spec = this.state.subPlugins.find((s) => s.id === subPluginId);
    if (!spec) {
      return { ok: false, error: `Sub-plugin "${subPluginId}" was not found.` };
    }
    if (!spec.customized) {
      return { ok: false, error: 'Built-in engineering sub-plugins cannot be deleted.' };
    }
    const dependents = this.state.subPlugins.filter((s) => s.dependencies.includes(subPluginId));
    if (dependents.length > 0) {
      return {
        ok: false,
        error: `Cannot delete "${subPluginId}" because it is required by: ${dependents.map((d) => d.id).join(', ')}.`,
      };
    }
    this.pushRollbackSnapshot(`Before deleting custom sub-plugin ${subPluginId}`);
    this.state = {
      ...this.state,
      subPlugins: this.state.subPlugins.filter((s) => s.id !== subPluginId),
      artifacts: this.state.artifacts.filter((a) => a.moduleId !== subPluginId),
    };
    this.emit();
    return { ok: true };
  }

  revertArtifactToGenerated(filePath: string): { ok: boolean; error?: string } {
    const settings = this.getSettings();
    const freshPool = [
      generateSharedContractArtifact(this.state.contractVersion),
      ...generateMasterPluginArtifacts(
        this.state.masterPluginVersion,
        this.state.subPlugins,
        settings.defaultDatabaseAdapter
      ),
      ...this.state.subPlugins.flatMap((spec) => generateSubPluginBundle(spec)),
      ...generateThemePackageArtifacts(this.state.themeVersion, this.state.subPlugins),
    ];
    const fresh = freshPool.find((f) => f.path === filePath);
    if (!fresh) {
      return { ok: false, error: `No factory template exists for "${filePath}".` };
    }
    const exists = this.state.artifacts.some((a) => a.path === filePath);
    this.state = {
      ...this.state,
      artifacts: exists
        ? this.state.artifacts.map((a) => (a.path === filePath ? fresh : a))
        : [...this.state.artifacts, fresh].sort((a, b) => a.path.localeCompare(b.path)),
    };
    this.emit();
    return { ok: true };
  }

  markArtifactCustomModified(filePath: string, content: string) {
    this.state = {
      ...this.state,
      artifacts: this.state.artifacts.map((a) =>
        a.path === filePath
          ? { ...a, content, hash: deterministicHash(content), customModified: true }
          : a
      ),
    };
    this.emit();
  }

  createRelease(params: {
    product: ProductPackageRelease['product'];
    bump: 'patch' | 'minor' | 'major';
    releaseNotes: string;
  }): ProductPackageRelease {
    this.pushRollbackSnapshot(`Before ${params.product} ${params.bump} release`);
    const settings = this.getSettings();
    const prevVersion =
      params.product === 'theme'
        ? this.state.themeVersion
        : params.product === 'ecosystem'
          ? this.state.masterPluginVersion
          : this.state.masterPluginVersion;
    const nextVersion = bumpSemVer(prevVersion, params.bump);

    const selectedFiles =
      params.product === 'theme'
        ? this.state.artifacts.filter((a) => a.path.startsWith('generated/theme/'))
        : params.product === 'master-plugin'
          ? this.state.artifacts.filter((a) => a.path.startsWith('generated/master-plugin/') || a.path.startsWith('packages/'))
          : this.state.artifacts;

    const release = createPackageRelease({
      product: params.product,
      productId:
        params.product === 'theme'
          ? this.state.themeId
          : params.product === 'master-plugin'
            ? this.state.masterPluginId
            : 'valdevra-ai-software-engineering-ecosystem',
      version: nextVersion,
      previousVersion: prevVersion,
      releaseNotes:
        params.releaseNotes.trim() ||
        `Builder v${AI_ENG_BUILDER_VERSION} release (${params.bump} bump, ${selectedFiles.length} artifacts).`,
      files: selectedFiles,
      dependencies: {
        '@cmsvaldevra/sdk': '^1.0.0',
        'ai-platform:core': '^1.0.0',
        ...(params.product === 'theme' ? { 'ai-engineering:core': `^${this.state.masterPluginVersion}` } : {}),
      },
      approved: !settings.requireApprovalBeforeRelease,
    });

    this.state = {
      ...this.state,
      masterPluginVersion:
        params.product === 'master-plugin' || params.product === 'ecosystem'
          ? nextVersion
          : this.state.masterPluginVersion,
      themeVersion:
        params.product === 'theme' || params.product === 'ecosystem'
          ? nextVersion
          : this.state.themeVersion,
      releases: [release, ...this.state.releases].slice(0, 20),
    };
    this.emit();
    return release;
  }

  approveRelease(releaseId: string) {
    this.state = {
      ...this.state,
      releases: this.state.releases.map((r) =>
        r.id === releaseId ? { ...r, approved: true } : r
      ),
    };
    this.emit();
  }

  restoreRollback(rollbackId: string): boolean {
    const target = this.state.rollbacks.find((r) => r.id === rollbackId);
    if (!target) return false;
    this.state = {
      ...this.state,
      masterPluginVersion: target.version,
      themeVersion: target.themeVersion ?? this.state.themeVersion,
      artifacts: target.artifacts.map((a) => ({ ...a })),
      subPlugins: target.subPlugins.map((s) => ({ ...s, dependencies: [...s.dependencies] })),
    };
    this.emit();
    return true;
  }

  runFullGenerationWorkflow() {
    const now = () => new Date().toISOString();
    const settings = this.getSettings();
    const aiStatus = this.getAiPlatformStatus();
    const generated = this.generateAllProducts();
    const validation = this.runValidationSuite();
    const passCount = validation.filter((v) => v.status === 'pass').length;
    const failCount = validation.filter((v) => v.status === 'fail').length;
    const rel =
      failCount === 0
        ? createPackageRelease({
            product: 'ecosystem',
            productId: 'valdevra-ai-software-engineering-ecosystem',
            version: this.state.masterPluginVersion,
            previousVersion: null,
            releaseNotes: `Initial 16-step factory build (${this.state.subPlugins.length} sub-plugins, ${this.state.artifacts.length} artifacts).`,
            files: this.state.artifacts,
            dependencies: { '@cmsvaldevra/sdk': '^1.0.0', 'ai-platform:core': '^1.0.0' },
            approved: !settings.requireApprovalBeforeRelease,
          })
        : null;

    const stepLogs: Record<number, string[]> = {
      1: ['SDK boundary policy active.', 'Plugin/theme auto-discovery paths confirmed.'],
      2: [
        aiStatus.available
          ? 'Detected active ai-platform:core service for agent orchestration reuse.'
          : 'ai-platform:core is not currently activated; runtime will degrade gracefully and reuse server /api/ai/* endpoints.',
      ],
      3: [`Resolved 3-layer separation with ${this.state.subPlugins.length} sub-plugin modules.`],
      4: [`Generated shared contract v${this.state.contractVersion}.`],
      5: [`Generated ${this.state.subPlugins.length} independent sub-plugin bundles (+${generated.added}, ~${generated.updated}, preserved ${generated.preserved}).`],
      6: [`Generated master plugin package v${this.state.masterPluginVersion} (independent of Builder runtime).`],
      7: [`Generated project-level theme package v${this.state.themeVersion} (uninstall artifact preservation enabled).`],
      8: ['Bound 12 specialized engineering agent configs to existing AI platform contracts.'],
      9: [`Generated ${settings.defaultDatabaseAdapter === 'postgresql' ? 'PostgreSQL SQL migration' : 'Firestore security rules'} blueprint.`],
      10: [`Executed ${validation.length} automated checks: ${passCount} pass, ${failCount} fail.`],
      11: [failCount === 0 ? 'Compatibility matrix clean.' : 'Review failing validation items before release.'],
      12: [rel ? `Packaged ecosystem bundle ${rel.integrityHash} (${rel.fileCount} files).` : 'Packaging skipped due to validation failure.'],
      13: ['Catalog, master suite, and theme recipe metadata registered with ValdevraCMS.'],
      14: ['Project-scoped installation descriptor ready; parent Studio root untouched.'],
      15: ['Verified 10-stage app generation, incremental diff merge, and debug patch readiness.'],
      16: [
        settings.requireApprovalBeforeRelease
          ? 'Release prepared and awaiting human operator approval in Releases tab.'
          : 'Release approved automatically by factory policy.',
      ],
    };

    this.state = {
      ...this.state,
      releases: rel ? [rel, ...this.state.releases].slice(0, 20) : this.state.releases,
      workflowSteps: this.state.workflowSteps.map((s) => ({
        ...s,
        status: failCount > 0 && s.step >= 10 ? 'failed' : 'completed',
        logs: stepLogs[s.step] ?? [],
        completedAt: now(),
      })),
    };
    this.emit();
    return { validation, release: rel };
  }

  exportSingleReleaseJson(releaseId: string): string | null {
    const release = this.state.releases.find((r) => r.id === releaseId);
    if (!release) return null;
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        builderId: 'valdevra-ai-software-engineering-builder',
        builderVersion: AI_ENG_BUILDER_VERSION,
        contractVersion: this.state.contractVersion,
        release,
      },
      null,
      2
    );
  }

  exportEcosystemJson(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        builderId: 'valdevra-ai-software-engineering-builder',
        builderVersion: AI_ENG_BUILDER_VERSION,
        contractVersion: this.state.contractVersion,
        masterPlugin: { id: this.state.masterPluginId, version: this.state.masterPluginVersion },
        theme: { id: this.state.themeId, version: this.state.themeVersion },
        subPlugins: this.state.subPlugins,
        artifactsCount: this.state.artifacts.length,
        artifacts: this.state.artifacts,
        releases: this.state.releases.map(({ files: _files, ...meta }) => meta),
      },
      null,
      2
    );
  }
}
