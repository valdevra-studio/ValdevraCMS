import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import { getStudioAuthHeaders } from '@/src/valdevra/authBridge';
import {
  createValdevraComputeEngine,
  type HardwareDeviceInfo,
  type ValdevraComputeEngine,
} from '@/src/valdevra/compute';
import { WEB_AI_PLUGIN_ID, WEB_AI_VERSION } from '../manifest';
import { WEB_AI_DEFAULTS, type WebAiSettings } from '../settings';
import { countTokens, redactSecrets, WebAiModelEngine } from './aiEngine';
import type {
  DistributionTarget,
  GeneratedComponentArtifact,
  ReuseRecommendation,
  WebAiAuditEntry,
  WebAiDatasetRecord,
  WebAiEvaluationBenchmark,
  WebAiInferenceRequest,
  WebAiInferenceResult,
  WebAiLogicalModule,
  WebAiModelProfile,
  WebAiOverviewSnapshot,
  WebAiProjectAnalysisReport,
  WebAiProjectKnowledgeEntry,
  WebAiSecurityFinding,
  WebAiTrainingJob,
  WebAiWorkflowRun,
} from './contracts';
import { EcosystemRegistryManager, scanCodeSecurity } from './ecosystemRegistry';
import { EngineeringIntelligenceManager } from './engineeringIntelligence';
import { cloneModulesCatalog } from './modulesCatalog';

export interface WebAiServerHardwarePayload {
  ok: boolean;
  hardware: HardwareDeviceInfo[];
  webgpuSupported: false;
  gpuAvailable: boolean;
  npuAvailable: boolean;
  probedAt: string;
}

export interface WebAiBenchmarkResult {
  backend: 'cpu-native';
  source?: 'browser-cpu' | 'server-node-cpu';
  matrixSize: number;
  iterations: number;
  operationsExecuted: number;
  durationMs: number;
  mflops: number;
  checksum: number;
  memoryUsedBytes: number;
}

export interface WebAiPersistedArtifact {
  id: string;
  name: string;
  version: string;
  target: string;
  validationStatus: 'verified' | 'warning' | 'failed';
  files: Array<{ path: string; content: string }>;
  criticalFindingsCount: number;
  savedAt: string;
}

export class WebAiController {
  readonly compute: ValdevraComputeEngine;
  readonly engine: WebAiModelEngine;
  readonly registry: EcosystemRegistryManager;
  readonly intelligence: EngineeringIntelligenceManager;

  private readonly api: ValdevraPluginAPI | null;
  private readonly getSettings: () => WebAiSettings;
  private readonly modules: WebAiLogicalModule[];
  private readonly audits: WebAiAuditEntry[] = [];
  private readonly securityFindings: WebAiSecurityFinding[] = [];
  private readonly listeners = new Set<() => void>();
  private serverHardware: HardwareDeviceInfo[] | null = null;
  private lastHardwareSource: 'server-node-os' | 'browser-local' = 'browser-local';
  private lastHardwareProbeMessage: string | null = null;
  private activeProjectId = 'studio-global';
  private activeScope: 'studio' | 'project' = 'studio';
  private cachedSnapshot: WebAiOverviewSnapshot | null = null;
  private runtimeOverrides: Partial<WebAiSettings> = {};
  private lastSelfTestResults: Array<{ id: string; suite: string; status: 'verified' | 'failed'; detail: string; durationMs: number }> = [];
  private lastBenchmarkResult: WebAiBenchmarkResult | null = null;
  private persistedArtifacts: WebAiPersistedArtifact[] = [];

  constructor(
    api: ValdevraPluginAPI | null,
    getSettings: () => WebAiSettings = () => WEB_AI_DEFAULTS
  ) {
    this.api = api;
    this.getSettings = getSettings;
    const settings = this.safeSettings();
    this.modules = cloneModulesCatalog();
    this.compute = createValdevraComputeEngine({
      memoryLimitBytes: settings.memoryBudgetMb * 1024 * 1024,
      maxConcurrency: settings.cpuMaxConcurrency,
    });
    this.engine = new WebAiModelEngine();
    this.registry = new EcosystemRegistryManager(this.modules);
    this.intelligence = new EngineeringIntelligenceManager();
    this.appendAudit({
      scope: 'studio',
      actorId: WEB_AI_PLUGIN_ID,
      action: 'web_ai.initialized',
      outcome: 'allowed',
      detail: `Initialized ${this.modules.length} logical modules with CPU-native compute backend (WebGPU disabled).`,
    });
  }

  private safeSettings(): WebAiSettings {
    try {
      return { ...WEB_AI_DEFAULTS, ...(this.getSettings() ?? {}), ...this.runtimeOverrides };
    } catch {
      return { ...WEB_AI_DEFAULTS, ...this.runtimeOverrides };
    }
  }

  getEffectiveSettings(): WebAiSettings {
    return this.safeSettings();
  }

  updateRuntimeOverrides(patch: Partial<WebAiSettings>): WebAiSettings {
    this.runtimeOverrides = { ...this.runtimeOverrides, ...patch };
    if (typeof patch.cpuMaxConcurrency === 'number') {
      this.compute.setMaxConcurrency(patch.cpuMaxConcurrency);
    }
    if (typeof patch.memoryBudgetMb === 'number') {
      this.compute.memory.setLimitBytes(patch.memoryBudgetMb * 1024 * 1024);
    }
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
      actorId: 'web-ai-configuration',
      action: 'config.update',
      outcome: 'allowed',
      detail: `Updated runtime config keys: ${Object.keys(patch).join(', ')}.`,
    });
    this.invalidate();
    return this.safeSettings();
  }

  resetRuntimeOverrides(): WebAiSettings {
    this.runtimeOverrides = {};
    const defaults = this.safeSettings();
    this.compute.setMaxConcurrency(defaults.cpuMaxConcurrency);
    this.compute.memory.setLimitBytes(defaults.memoryBudgetMb * 1024 * 1024);
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
      actorId: 'web-ai-configuration',
      action: 'config.reset',
      outcome: 'allowed',
      detail: 'Reset runtime configuration overrides back to plugin defaults.',
    });
    this.invalidate();
    return defaults;
  }

  getLastSelfTestResults() {
    return this.lastSelfTestResults.map((r) => ({ ...r }));
  }

  /**
   * Executes an optional module operation inside an isolated error boundary so a single
   * failing module never crashes the entire Web AI Master Plugin.
   */
  runWithModuleBoundary<T>(moduleId: string, fn: () => T, fallback: T): T {
    try {
      const value = fn();
      const mod = this.modules.find((m) => m.id === moduleId);
      if (mod && mod.status === 'error') {
        mod.status = 'active';
        delete mod.lastError;
      }
      return value;
    } catch (err) {
      const mod = this.modules.find((m) => m.id === moduleId);
      const message = err instanceof Error ? err.message : String(err);
      if (mod) {
        mod.status = 'error';
        mod.lastError = message;
      }
      this.appendAudit({
        scope: this.activeScope,
        projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
        actorId: moduleId,
        action: 'module.error_boundary',
        outcome: 'error',
        detail: `Contained error in module "${moduleId}": ${message}`,
      });
      this.invalidate();
      return fallback;
    }
  }

  setContext(scope: 'studio' | 'project', projectId?: string): void {
    const nextProject = scope === 'project' && projectId ? projectId : 'studio-global';
    if (this.activeScope === scope && this.activeProjectId === nextProject) return;
    if (this.activeProjectId !== nextProject) {
      this.persistedArtifacts = [];
    }
    this.activeScope = scope;
    this.activeProjectId = nextProject;
    this.invalidate();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private invalidate(): void {
    this.cachedSnapshot = null;
    for (const listener of this.listeners) {
      listener();
    }
  }

  getLastBenchmark(): WebAiBenchmarkResult | null {
    return this.lastBenchmarkResult ? { ...this.lastBenchmarkResult } : null;
  }

  getLastHardwareSource(): 'server-node-os' | 'browser-local' {
    return this.lastHardwareSource;
  }

  getLastHardwareProbeMessage(): string | null {
    return this.lastHardwareProbeMessage;
  }

  getPersistedArtifacts(): WebAiPersistedArtifact[] {
    return this.persistedArtifacts.map((a) => ({
      ...a,
      files: a.files.map((f) => ({ ...f })),
    }));
  }

  getSnapshot = (): WebAiOverviewSnapshot => {
    if (this.cachedSnapshot) return this.cachedSnapshot;
    const settings = this.safeSettings();
    const projectId = this.activeProjectId;
    const models = this.engine.getModels();
    const localWeightsLoaded = models.some(
      (m) => m.kind !== 'builtin-deterministic-planner' && m.kind !== 'catalog-spec' && m.status === 'loaded'
    );
    const snap: WebAiOverviewSnapshot = {
      scope: this.activeScope,
      projectId,
      version: WEB_AI_VERSION,
      modules: this.modules.map((m) => ({ ...m, dependencies: [...m.dependencies], permissions: [...m.permissions] })),
      models,
      sessions: this.engine.getSessions(this.activeScope === 'project' ? projectId : undefined),
      datasets: this.engine.getDatasets(this.activeScope === 'project' ? projectId : undefined),
      trainingJobs: this.engine.getTrainingJobs(),
      evaluations: this.engine.getEvaluations(),
      globalRegistry: this.registry.getGlobalRegistry(),
      masterRegistry: this.registry.getMasterRegistry(),
      projectRegistry: this.registry.getProjectRegistry(projectId),
      generatedArtifacts: this.registry.getGeneratedArtifacts(),
      agents: this.intelligence.getAgents(),
      workflows: this.intelligence.getWorkflows(this.activeScope === 'project' ? projectId : undefined),
      knowledge: {
        entries: this.intelligence.getKnowledge(projectId),
        analysis: this.intelligence.getAnalysis(projectId),
      },
      securityFindings: this.securityFindings.map((f) => ({ ...f })),
      productionChecks: this.intelligence.evaluateProductionReadiness({
        securityFindings: this.securityFindings,
        webgpuEnabled: false,
        hasRealServerHardware: this.serverHardware !== null,
        localWeightsLoaded,
        approvalGateEnabled: settings.requireApprovalForWrites,
      }),
      audits: this.audits
        .filter((a) => this.activeScope === 'studio' || a.projectId === projectId || a.scope === 'studio')
        .slice(0, 80)
        .map((a) => ({ ...a })),
      compute: this.compute.getDiagnostics(),
      hardware: this.serverHardware ?? this.compute.discoverHardware(),
      permissionsSummary: {
        projectIsolated: true,
        trainingDefaultOptIn: false,
        webgpuEnabled: false,
        secretRedactionEnabled: settings.redactSecretsInPrompts,
        approvalGateEnabled: settings.requireApprovalForWrites,
      },
    };
    this.cachedSnapshot = snap;
    return snap;
  };

  async hydrate(): Promise<void> {
    // Avoid unauthenticated 401 console errors on initial Studio boot.
    // Operators trigger live node:os server probing explicitly via "Probe Hardware".
    this.invalidate();
  }

  async shutdown(): Promise<void> {
    this.appendAudit({
      scope: 'studio',
      actorId: WEB_AI_PLUGIN_ID,
      action: 'web_ai.shutdown',
      outcome: 'allowed',
      detail: 'Deactivated gracefully; project artifacts and registries preserved.',
    });
    this.invalidate();
  }

  async probeServerHardware(): Promise<HardwareDeviceInfo[]> {
    if (typeof fetch === 'undefined') {
      this.lastHardwareSource = 'browser-local';
      this.lastHardwareProbeMessage = 'Using local runtime hardware discovery.';
      return this.compute.discoverHardware();
    }
    try {
      const res = await fetch('/api/studio/web-ai/hardware', {
        credentials: 'same-origin',
        headers: { ...getStudioAuthHeaders() },
      });
      if (res.ok) {
        const data = (await res.json()) as WebAiServerHardwarePayload;
        if (data?.ok && Array.isArray(data.hardware) && data.hardware.length > 0) {
          this.serverHardware = data.hardware;
          this.lastHardwareSource = 'server-node-os';
          this.lastHardwareProbeMessage = `Verified server CPU probe via node:os (${data.hardware[0].logicalCores} logical cores, WebGPU disabled).`;
          this.appendAudit({
            scope: 'studio',
            actorId: 'web-ai-hardware-manager',
            action: 'hardware.probe',
            outcome: 'allowed',
            detail: this.lastHardwareProbeMessage,
          });
          this.invalidate();
          return data.hardware;
        }
      }
      if (res.status === 401 || res.status === 403) {
        this.lastHardwareSource = 'browser-local';
        this.lastHardwareProbeMessage = 'Studio sign-in required for live server node:os probe — showing browser estimate.';
        this.invalidate();
        return this.compute.discoverHardware();
      }
      this.lastHardwareSource = 'browser-local';
      this.lastHardwareProbeMessage = `Server hardware probe returned HTTP ${res.status} — showing browser estimate.`;
    } catch {
      this.lastHardwareSource = 'browser-local';
      this.lastHardwareProbeMessage = 'Server hardware route unreachable — showing browser estimate.';
    }
    this.invalidate();
    return this.compute.discoverHardware();
  }

  async runCpuBenchmark(matrixSize = 64, iterations = 6) {
    const result = await this.compute.runCpuBenchmark({
      matrixSize,
      iterations,
      owner: `${this.activeScope}:${this.activeProjectId}`,
    });
    this.lastBenchmarkResult = { ...result, source: 'browser-cpu' };
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
      actorId: 'web-ai-compute-engine',
      action: 'compute.benchmark',
      outcome: 'allowed',
      detail: `Browser CPU benchmark ${result.matrixSize}x${result.matrixSize}x${result.iterations}: ${result.durationMs}ms (${result.mflops} MFLOP/s).`,
    });
    this.invalidate();
    return this.lastBenchmarkResult;
  }

  async runServerCpuBenchmark(
    matrixSize = 64,
    iterations = 6
  ): Promise<{ ok: true; result: WebAiBenchmarkResult } | { ok: false; message: string }> {
    if (typeof fetch === 'undefined') {
      return { ok: false, message: 'Server benchmark endpoint is unavailable in this environment.' };
    }
    try {
      const res = await fetch('/api/studio/web-ai/compute/benchmark', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', ...getStudioAuthHeaders() },
        body: JSON.stringify({ backend: 'cpu-native', matrixSize, iterations }),
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Studio superadmin authentication required to run the Node.js server CPU benchmark.' };
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        result?: WebAiBenchmarkResult;
      };
      if (!res.ok || !data.result) {
        return { ok: false, message: data.error ?? `Server benchmark failed (HTTP ${res.status}).` };
      }
      this.lastBenchmarkResult = { ...data.result, source: 'server-node-cpu' };
      this.appendAudit({
        scope: 'studio',
        actorId: 'web-ai-compute-engine',
        action: 'compute.server_benchmark',
        outcome: 'allowed',
        detail: `Server Node.js CPU benchmark ${data.result.matrixSize}x${data.result.matrixSize}x${data.result.iterations}: ${data.result.durationMs}ms (${data.result.mflops} MFLOP/s).`,
      });
      this.invalidate();
      return { ok: true, result: this.lastBenchmarkResult };
    } catch {
      return { ok: false, message: 'Unable to reach server CPU benchmark route.' };
    }
  }

  loadModel(modelId: string): WebAiModelProfile {
    const model = this.engine.loadModel(modelId);
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-model-manager',
      action: 'model.load',
      outcome: 'allowed',
      detail: `Marked model "${model.id}" loaded (${model.kind}).`,
    });
    this.invalidate();
    return model;
  }

  unloadModel(modelId: string): WebAiModelProfile {
    const model = this.engine.unloadModel(modelId);
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-model-manager',
      action: 'model.unload',
      outcome: 'allowed',
      detail: `Unloaded model "${model.id}".`,
    });
    this.invalidate();
    return model;
  }

  async verifyModel(modelId: string): Promise<WebAiModelProfile> {
    const model = await this.engine.verifyModelIntegrity(modelId);
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-model-versioning',
      action: 'model.verify_checksum',
      outcome: 'allowed',
      detail: `Verified SHA-256 fingerprint for "${model.id}".`,
    });
    this.invalidate();
    return model;
  }

  async infer(req: Omit<WebAiInferenceRequest, 'projectId'> & { projectId?: string }): Promise<WebAiInferenceResult> {
    const settings = this.safeSettings();
    const projectId = req.projectId ?? this.activeProjectId;
    const reuse = this.registry.recommendReuse(req.prompt, projectId);
    const ecosystemSummary = `Reuse Engine decision: ${reuse.decision} (${reuse.rationale})`;
    const result = await this.engine.runDeterministicInference(
      { ...req, projectId },
      {
        redact: settings.redactSecretsInPrompts,
        maxContextTokens: settings.maxContextTokens,
        preferredMode: settings.defaultInferenceMode,
        ecosystemSummary,
      }
    );
    this.appendAudit({
      scope: this.activeScope,
      projectId,
      actorId: 'web-ai-runtime',
      action: 'inference.completed',
      outcome: 'allowed',
      detail: `model=${result.modelId} in=${result.inputTokens} out=${result.outputTokens} redacted=${result.redactedSecretsCount} (${result.durationMs}ms).`,
    });
    this.invalidate();
    return result;
  }

  deleteSession(sessionId: string): boolean {
    const removed = this.engine.deleteSession(sessionId);
    if (!removed) return false;
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-session-manager',
      action: 'session.delete',
      outcome: 'allowed',
      detail: `Removed session "${sessionId}".`,
    });
    this.invalidate();
    return true;
  }

  registerDataset(input: {
    name: string;
    source: WebAiDatasetRecord['source'];
    license: string;
    trainingConsent: boolean;
    recordCount: number;
    tokenEstimate: number;
  }): WebAiDatasetRecord {
    const settings = this.safeSettings();
    const ds = this.engine.registerDataset(
      { ...input, projectId: input.source === 'project-code' ? this.activeProjectId : undefined },
      settings.allowProjectTrainingOptIn
    );
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-datasets',
      action: 'dataset.register',
      outcome: ds.status === 'blocked-no-consent' ? 'blocked' : 'allowed',
      detail:
        ds.status === 'blocked-no-consent'
          ? `Blocked dataset "${ds.name}": missing explicit project training consent.`
          : `Registered dataset "${ds.name}" (${ds.license}).`,
    });
    this.invalidate();
    return ds;
  }

  createTrainingJob(input: {
    name: string;
    method: WebAiTrainingJob['method'];
    baseModelId: string;
    datasetId: string;
    versionTag: string;
  }): WebAiTrainingJob {
    const job = this.engine.createTrainingJob(input);
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-training',
      action: 'training.create_job',
      outcome: job.status === 'blocked' ? 'blocked' : 'allowed',
      detail: `${job.method.toUpperCase()} job "${job.name}" status=${job.status}.`,
    });
    this.invalidate();
    return job;
  }

  recommendReuse(query: string): ReuseRecommendation {
    return this.registry.recommendReuse(query, this.activeProjectId);
  }

  installComponent(componentId: string): void {
    const installed = this.registry.installIntoProject(this.activeProjectId, componentId);
    this.appendAudit({
      scope: 'project',
      projectId: this.activeProjectId,
      actorId: 'web-ai-project-isolation',
      action: 'registry.install_project',
      outcome: 'allowed',
      detail: `Installed "${installed.id}" v${installed.version} into project "${this.activeProjectId}".`,
    });
    this.invalidate();
  }

  removeComponent(componentId: string): void {
    const removed = this.registry.removeFromProject(this.activeProjectId, componentId);
    if (removed) {
      this.appendAudit({
        scope: 'project',
        projectId: this.activeProjectId,
        actorId: 'web-ai-project-isolation',
        action: 'registry.remove_project',
        outcome: 'allowed',
        detail: `Removed "${componentId}" from project "${this.activeProjectId}".`,
      });
      this.invalidate();
    }
  }

  generateComponent(input: {
    name: string;
    description: string;
    target: DistributionTarget;
    version?: string;
    dependencies?: string[];
    permissions?: string[];
    customCodeSnippet?: string;
  }): GeneratedComponentArtifact {
    const artifact = this.registry.generateComponent(input);
    if (artifact.securityFindings.length > 0) {
      this.securityFindings.unshift(...artifact.securityFindings);
    }
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
      actorId: 'web-ai-component-generator',
      action: 'component.generate',
      outcome: artifact.validationStatus === 'failed' ? 'blocked' : 'allowed',
      detail: `Generated "${artifact.id}" (${artifact.target}) validation=${artifact.validationStatus} findings=${artifact.securityFindings.length}.`,
    });
    this.invalidate();
    return artifact;
  }

  requestPublication(componentId: string): void {
    const rec = this.registry.requestGlobalPublication(componentId);
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-integrations',
      action: 'registry.request_publication',
      outcome: 'approval-required',
      detail: `Requested global publication for "${rec.id}" v${rec.version}.`,
    });
    this.invalidate();
  }

  approvePublication(componentId: string): void {
    const rec = this.registry.approveAndPublish(componentId);
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-integrations',
      action: 'registry.publish_global',
      outcome: 'allowed',
      detail: `Published "${rec.id}" v${rec.version} to Global Registry view.`,
    });
    this.invalidate();
  }

  analyzeProject(): WebAiProjectAnalysisReport {
    const settings = this.safeSettings();
    const report = this.intelligence.analyzeProject(this.activeProjectId, this.registry, {
      databaseTarget: settings.defaultDatabaseTarget,
    });
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-project-understanding',
      action: 'project.analyze',
      outcome: 'allowed',
      detail: `Analyzed project "${this.activeProjectId}" (${report.detectedPlugins.length} plugins, target DB: ${report.databaseTarget}).`,
    });
    this.invalidate();
    return report;
  }

  addKnowledge(input: {
    title: string;
    kind: WebAiProjectKnowledgeEntry['kind'];
    content: string;
  }): WebAiProjectKnowledgeEntry {
    const safe = redactSecrets(input.content);
    const entry = this.intelligence.addKnowledgeEntry({
      projectId: this.activeProjectId,
      title: input.title,
      kind: input.kind,
      content: safe.text,
    });
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-knowledge',
      action: 'knowledge.add',
      outcome: 'allowed',
      detail: `Added project knowledge "${entry.title}" (trainingConsent=false, redacted=${safe.redactedCount}).`,
    });
    this.invalidate();
    return entry;
  }

  removeKnowledge(entryId: string): boolean {
    const removed = this.intelligence.removeKnowledgeEntry(this.activeProjectId, entryId);
    if (!removed) return false;
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-knowledge',
      action: 'knowledge.remove',
      outcome: 'allowed',
      detail: `Removed project knowledge entry "${entryId}".`,
    });
    this.invalidate();
    return true;
  }

  async syncKnowledgeFromServer(): Promise<{ ok: boolean; message: string; count: number; artifactCount?: number }> {
    if (this.activeScope !== 'project') {
      return { ok: false, message: 'Open a project workspace to sync project-isolated knowledge from the server.', count: 0 };
    }
    try {
      const res = await fetch(`/api/studio/projects/${encodeURIComponent(this.activeProjectId)}/web-ai/state`, {
        credentials: 'same-origin',
        headers: { ...getStudioAuthHeaders() },
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Studio authentication required to read persisted project knowledge.', count: 0 };
      }
      if (!res.ok) {
        return { ok: false, message: `Server returned HTTP ${res.status} while loading project state.`, count: 0 };
      }
      const data = (await res.json()) as {
        state?: {
          notes?: Array<{ id: string; title: string; kind: WebAiProjectKnowledgeEntry['kind']; content: string; updatedAt: string }>;
          artifacts?: Array<{ id: string }>;
        };
      };
      const notes = Array.isArray(data?.state?.notes) ? data.state.notes : [];
      const artifactCount = Array.isArray(data?.state?.artifacts) ? data.state.artifacts.length : 0;
      this.intelligence.replaceProjectKnowledge(
        this.activeProjectId,
        notes.map((n) => ({
          id: n.id,
          projectId: this.activeProjectId,
          title: n.title,
          kind: n.kind ?? 'note',
          content: n.content,
          trainingConsent: false,
          updatedAt: n.updatedAt,
        }))
      );
      this.appendAudit({
        scope: 'project',
        projectId: this.activeProjectId,
        actorId: 'web-ai-knowledge',
        action: 'knowledge.sync_from_server',
        outcome: 'allowed',
        detail: `Loaded ${notes.length} persisted knowledge note(s) and ${artifactCount} saved artifact(s) for project "${this.activeProjectId}".`,
      });
      this.invalidate();
      return {
        ok: true,
        message: `Synced ${notes.length} knowledge note(s) from server (${artifactCount} saved artifact(s) on server).`,
        count: notes.length,
        artifactCount,
      };
    } catch {
      return { ok: false, message: 'Unable to reach project Web AI server route.', count: 0 };
    }
  }

  async saveKnowledgeToServer(input: {
    title: string;
    kind: WebAiProjectKnowledgeEntry['kind'];
    content: string;
  }): Promise<{ ok: boolean; message: string; entry?: WebAiProjectKnowledgeEntry }> {
    if (this.activeScope !== 'project') {
      return { ok: false, message: 'Open a project workspace to persist knowledge to the server.' };
    }
    try {
      const res = await fetch(`/api/studio/projects/${encodeURIComponent(this.activeProjectId)}/web-ai/knowledge`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', ...getStudioAuthHeaders() },
        body: JSON.stringify(input),
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Studio authentication with projects:write permission required to persist notes.' };
      }
      if (!res.ok) {
        return { ok: false, message: `Server rejected save (HTTP ${res.status}).` };
      }
      const data = (await res.json().catch(() => ({}))) as {
        entry?: { id: string; title: string; kind: WebAiProjectKnowledgeEntry['kind']; content: string; updatedAt: string };
        redactedSecretsCount?: number;
      };
      let savedEntry: WebAiProjectKnowledgeEntry | undefined;
      if (data.entry?.id) {
        savedEntry = {
          id: data.entry.id,
          projectId: this.activeProjectId,
          title: data.entry.title,
          kind: data.entry.kind ?? input.kind,
          content: data.entry.content,
          trainingConsent: false,
          updatedAt: data.entry.updatedAt,
        };
        const current = this.intelligence.getKnowledge(this.activeProjectId).filter((e) => e.id !== savedEntry!.id);
        this.intelligence.replaceProjectKnowledge(this.activeProjectId, [savedEntry, ...current]);
        this.appendAudit({
          scope: 'project',
          projectId: this.activeProjectId,
          actorId: 'web-ai-knowledge',
          action: 'knowledge.save_server',
          outcome: 'allowed',
          detail: `Saved "${savedEntry.title}" on server (trainingConsent=false, redacted=${data.redactedSecretsCount ?? 0}).`,
        });
        this.invalidate();
      }
      return {
        ok: true,
        message: `Saved project knowledge atomically on server (trainingConsent=false${data.redactedSecretsCount ? `, ${data.redactedSecretsCount} secret(s) redacted` : ''}).`,
        entry: savedEntry,
      };
    } catch {
      return { ok: false, message: 'Unable to reach project Web AI server route.' };
    }
  }

  async deleteKnowledgeFromServer(entryId: string): Promise<{ ok: boolean; message: string }> {
    if (this.activeScope !== 'project') {
      return { ok: false, message: 'Open a project workspace to delete server-persisted knowledge.' };
    }
    try {
      const res = await fetch(
        `/api/studio/projects/${encodeURIComponent(this.activeProjectId)}/web-ai/knowledge/${encodeURIComponent(entryId)}`,
        {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { ...getStudioAuthHeaders() },
        }
      );
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Studio authentication with projects:write permission required to delete server notes.' };
      }
      if (res.status === 404) {
        return { ok: false, message: 'Note was not stored on the server (removed locally if present).' };
      }
      if (!res.ok) {
        return { ok: false, message: `Server rejected delete (HTTP ${res.status}).` };
      }
      this.intelligence.removeKnowledgeEntry(this.activeProjectId, entryId);
      this.appendAudit({
        scope: 'project',
        projectId: this.activeProjectId,
        actorId: 'web-ai-knowledge',
        action: 'knowledge.delete_server',
        outcome: 'allowed',
        detail: `Deleted server knowledge entry "${entryId}".`,
      });
      this.invalidate();
      return { ok: true, message: 'Deleted knowledge note from server.' };
    } catch {
      return { ok: false, message: 'Unable to reach project Web AI server route.' };
    }
  }

  async loadArtifactsFromServer(): Promise<{
    ok: boolean;
    message: string;
    count: number;
    artifacts: WebAiPersistedArtifact[];
  }> {
    if (this.activeScope !== 'project') {
      return {
        ok: false,
        message: 'Open a project workspace to load persisted project artifacts from the server.',
        count: 0,
        artifacts: [],
      };
    }
    try {
      const res = await fetch(
        `/api/studio/projects/${encodeURIComponent(this.activeProjectId)}/web-ai/artifacts`,
        {
          credentials: 'same-origin',
          headers: { ...getStudioAuthHeaders() },
        }
      );
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          message: 'Studio authentication with projects:read permission required to load saved artifacts.',
          count: 0,
          artifacts: [],
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          message: `Server returned HTTP ${res.status} while loading saved artifacts.`,
          count: 0,
          artifacts: [],
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        artifacts?: WebAiPersistedArtifact[];
      };
      const artifacts = Array.isArray(data.artifacts) ? data.artifacts : [];
      this.persistedArtifacts = artifacts;
      this.appendAudit({
        scope: 'project',
        projectId: this.activeProjectId,
        actorId: 'web-ai-registry',
        action: 'artifact.load_from_server',
        outcome: 'allowed',
        detail: `Loaded ${artifacts.length} server-persisted artifact(s) for project "${this.activeProjectId}".`,
      });
      this.invalidate();
      return {
        ok: true,
        message: `Loaded ${artifacts.length} saved artifact(s) from server.`,
        count: artifacts.length,
        artifacts: this.getPersistedArtifacts(),
      };
    } catch {
      return {
        ok: false,
        message: 'Unable to reach project Web AI server route.',
        count: 0,
        artifacts: [],
      };
    }
  }

  async saveArtifactToServer(artifact: GeneratedComponentArtifact): Promise<{ ok: boolean; message: string }> {
    if (this.activeScope !== 'project') {
      return { ok: false, message: 'Open a project workspace to persist generated artifacts to the server.' };
    }
    try {
      const res = await fetch(`/api/studio/projects/${encodeURIComponent(this.activeProjectId)}/web-ai/artifacts`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', ...getStudioAuthHeaders() },
        body: JSON.stringify({
          id: artifact.id,
          name: artifact.name,
          version: artifact.version,
          target: artifact.target,
          files: artifact.files.map((f) => ({ path: f.path, content: f.content })),
        }),
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: 'Studio authentication with projects:write permission required to save artifacts.' };
      }
      if (!res.ok) {
        return { ok: false, message: `Server rejected artifact save (HTTP ${res.status}).` };
      }
      const data = (await res.json()) as { artifact?: WebAiPersistedArtifact };
      if (data.artifact?.id) {
        this.persistedArtifacts = [
          data.artifact,
          ...this.persistedArtifacts.filter((a) => a.id !== data.artifact!.id),
        ];
        this.invalidate();
      }
      return {
        ok: true,
        message: `Saved "${artifact.id}" to server (validation=${data.artifact?.validationStatus ?? artifact.validationStatus}, critical=${data.artifact?.criticalFindingsCount ?? 0}).`,
      };
    } catch {
      return { ok: false, message: 'Unable to reach project Web AI server route.' };
    }
  }

  exportAuditLogJson(): string {
    const filtered = this.audits.filter(
      (a) => this.activeScope === 'studio' || a.projectId === this.activeProjectId || a.scope === 'studio'
    );
    return JSON.stringify(
      {
        scope: this.activeScope,
        projectId: this.activeProjectId,
        exportedAt: new Date().toISOString(),
        entries: filtered,
      },
      null,
      2
    );
  }

  clearAuditLog(): void {
    this.audits.length = 0;
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
      actorId: 'web-ai-observability',
      action: 'audit.cleared',
      outcome: 'allowed',
      detail: 'Operator cleared previous audit log view.',
    });
    this.invalidate();
  }

  startWorkflow(request: string): WebAiWorkflowRun {
    const settings = this.safeSettings();
    const run = this.intelligence.createWorkflow(
      this.activeProjectId,
      redactSecrets(request).text,
      settings.requireApprovalForWrites
    );
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-workflows',
      action: 'workflow.start',
      outcome: run.status === 'awaiting-approval' ? 'approval-required' : 'allowed',
      detail: `Workflow "${run.id}" started (status=${run.status}).`,
    });
    this.invalidate();
    return run;
  }

  approveWorkflow(workflowId: string): WebAiWorkflowRun {
    const run = this.intelligence.approveWorkflow(workflowId);
    this.appendAudit({
      scope: this.activeScope,
      projectId: run.projectId,
      actorId: 'web-ai-workflows',
      action: 'workflow.approve',
      outcome: 'allowed',
      detail: `Approved workflow "${run.id}".`,
    });
    this.invalidate();
    return run;
  }

  cancelWorkflow(workflowId: string): WebAiWorkflowRun {
    const run = this.intelligence.cancelWorkflow(workflowId);
    this.appendAudit({
      scope: this.activeScope,
      projectId: run.projectId,
      actorId: 'web-ai-workflows',
      action: 'workflow.cancel',
      outcome: 'allowed',
      detail: `Cancelled workflow "${run.id}".`,
    });
    this.invalidate();
    return run;
  }

  rollbackWorkflow(workflowId: string): WebAiWorkflowRun {
    const run = this.intelligence.rollbackWorkflow(workflowId);
    this.appendAudit({
      scope: this.activeScope,
      projectId: run.projectId,
      actorId: 'web-ai-workflows',
      action: 'workflow.rollback',
      outcome: 'allowed',
      detail: `Rolled back workflow "${run.id}".`,
    });
    this.invalidate();
    return run;
  }

  scanSnippet(source: string, location = 'manual-scan.ts'): WebAiSecurityFinding[] {
    const findings = scanCodeSecurity(source, location);
    if (findings.length > 0) {
      this.securityFindings.unshift(...findings);
    }
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-security',
      action: 'security.scan',
      outcome: findings.some((f) => f.severity === 'critical') ? 'blocked' : 'allowed',
      detail: `Scanned "${location}": ${findings.length} finding(s).`,
    });
    this.invalidate();
    return findings;
  }

  clearSecurityFindings(): void {
    const cleared = this.securityFindings.length;
    this.securityFindings.length = 0;
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeProjectId,
      actorId: 'web-ai-security',
      action: 'security.clear_findings',
      outcome: 'allowed',
      detail: `Cleared ${cleared} recorded security finding(s) for re-verification.`,
    });
    this.invalidate();
  }

  toggleModule(moduleId: string, enabled: boolean): void {
    const mod = this.modules.find((m) => m.id === moduleId);
    if (!mod || !mod.optional) return;
    mod.status = enabled ? 'active' : 'disabled';
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-core',
      action: 'module.toggle',
      outcome: 'allowed',
      detail: `Module "${moduleId}" set to ${mod.status}.`,
    });
    this.invalidate();
  }

  setComputeConcurrency(limit: number): number {
    const safe = Math.max(1, Math.min(16, Math.floor(limit)));
    this.updateRuntimeOverrides({ cpuMaxConcurrency: safe });
    return this.compute.getMaxConcurrency();
  }

  setComputeMemoryLimitMb(mb: number): number {
    const safe = Math.max(64, Math.min(8192, Math.floor(mb)));
    this.updateRuntimeOverrides({ memoryBudgetMb: safe });
    return Math.round(this.compute.memory.getLimitBytes() / (1024 * 1024));
  }

  registerLocalModelProfile(input: {
    id: string;
    name: string;
    kind: 'local-loopback-ollama' | 'local-loopback-openai';
    endpointUrl: string;
    contextWindowTokens?: number;
    estimatedRamMb?: number;
  }): WebAiModelProfile {
    let parsed: URL;
    try {
      parsed = new URL(input.endpointUrl.trim());
    } catch {
      throw new Error('Invalid endpoint URL.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Embedded URL credentials are not permitted.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only http:// and https:// loopback URLs are allowed.');
    }
    const host = parsed.hostname.toLowerCase();
    if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
      throw new Error(`Blocked non-loopback host "${host}". Local model endpoints must use 127.0.0.1, localhost, or [::1].`);
    }
    const registered = this.engine.registerModel({
      id: input.id.trim(),
      name: input.name.trim() || input.id.trim(),
      version: '1.0.0',
      kind: input.kind,
      architecture: input.kind === 'local-loopback-ollama' ? 'External Local Server (Ollama)' : 'External Local Server (OpenAI-Compatible)',
      format: 'External server-managed',
      quantization: 'Server-managed',
      parameterEstimate: 'User-selected',
      contextWindowTokens: Math.max(1024, Math.floor(input.contextWindowTokens ?? 16384)),
      maxOutputTokens: 4096,
      estimatedRamMb: Math.max(512, Math.floor(input.estimatedRamMb ?? 4096)),
      recommendedBackend: 'cpu-native',
      status: 'configured',
      streaming: true,
      toolCalling: input.kind === 'local-loopback-openai',
      structuredOutput: true,
      endpointUrl: parsed.origin + parsed.pathname.replace(/\/$/, ''),
      specializations: ['TypeScript', 'Web Development', 'ValdevraCMS'],
      honestCapabilityNote: 'User-configured loopback adapter. Requires a running local inference server.',
    });
    this.appendAudit({
      scope: 'studio',
      actorId: 'web-ai-model-manager',
      action: 'model.register_local',
      outcome: 'allowed',
      detail: `Registered loopback model profile "${registered.id}" (${registered.endpointUrl}).`,
    });
    this.invalidate();
    return registered;
  }

  async probeLocalModelEndpoint(
    endpointUrl: string,
    kind: 'ollama' | 'openai'
  ): Promise<{ reachable: boolean; message: string; latencyMs: number; endpoint: string }> {
    let parsed: URL;
    try {
      parsed = new URL(endpointUrl.trim());
    } catch {
      return { reachable: false, message: 'Invalid URL syntax.', latencyMs: 0, endpoint: endpointUrl };
    }
    if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname.toLowerCase())) {
      return {
        reachable: false,
        message: `Blocked non-loopback host "${parsed.hostname}". Use 127.0.0.1, localhost, or [::1].`,
        latencyMs: 0,
        endpoint: parsed.origin,
      };
    }
    const started = Date.now();
    try {
      const res = await fetch('/api/studio/web-ai/models/probe-local', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', ...getStudioAuthHeaders() },
        body: JSON.stringify({ endpointUrl: parsed.toString(), kind }),
      });
      if (res.status === 401 || res.status === 403) {
        return {
          reachable: false,
          message: 'Studio superadmin authentication required to run server-side loopback probes.',
          latencyMs: Date.now() - started,
          endpoint: parsed.origin,
        };
      }
      const data = (await res.json()) as { reachable?: boolean; message?: string; error?: string; latencyMs?: number };
      return {
        reachable: Boolean(data.reachable),
        message: data.message ?? data.error ?? 'Probe completed.',
        latencyMs: data.latencyMs ?? Date.now() - started,
        endpoint: parsed.origin,
      };
    } catch {
      return {
        reachable: false,
        message: 'Could not reach server probe route.',
        latencyMs: Date.now() - started,
        endpoint: parsed.origin,
      };
    }
  }

  async runSelfTestDiagnostics(): Promise<Array<{ id: string; suite: string; status: 'verified' | 'failed'; detail: string; durationMs: number }>> {
    const results: Array<{ id: string; suite: string; status: 'verified' | 'failed'; detail: string; durationMs: number }> = [];

    const check = async (id: string, suite: string, fn: () => Promise<string> | string) => {
      const t0 = Date.now();
      try {
        const detail = await fn();
        results.push({ id, suite, status: 'verified', detail, durationMs: Math.max(0, Date.now() - t0) });
      } catch (err) {
        results.push({
          id,
          suite,
          status: 'failed',
          detail: err instanceof Error ? err.message : String(err),
          durationMs: Math.max(0, Date.now() - t0),
        });
      }
    };

    await check('diag-no-webgpu', 'Compute Engine No-WebGPU Guard', () => {
      const caps = this.compute.getCapabilities();
      if (caps.webgpuSupported || caps.webgpuFallbackAllowed) {
        throw new Error('WebGPU policy violation detected.');
      }
      return 'webgpuSupported=false, activeBackend=cpu-native.';
    });

    await check('diag-cpu-pipe', 'CPU Pipeline Execution', async () => {
      const pipe = await this.compute.runPipeline(
        'self-test',
        3,
        [
          { id: 'mul', name: 'multiply', run: (v) => v * 4 },
          { id: 'add', name: 'add', run: (v) => v + 2 },
        ],
        { owner: 'self-test' }
      );
      if (pipe.state !== 'completed' || pipe.output !== 14) {
        throw new Error(`Unexpected pipeline result: ${pipe.state}/${pipe.output}`);
      }
      return `Verified CPU pipeline output=14 in ${pipe.totalDurationMs}ms.`;
    });

    await check('diag-secret-redact', 'Secret Redaction Filter', () => {
      const res = redactSecrets('token sk-1234567890abcdefghijklmnop');
      if (res.text.includes('sk-1234567890') || res.redactedCount < 1) {
        throw new Error('Secret redactor failed to strip sample API key.');
      }
      return `Redacted ${res.redactedCount} secret pattern(s).`;
    });

    await check('diag-tokenizer', 'Tokenizer & Context Estimator', () => {
      const n = countTokens('ValdevraCMS TypeScript PostgreSQL 2026');
      if (n < 4) throw new Error(`Expected >=4 tokens, got ${n}.`);
      return `Counted ${n} subword tokens.`;
    });

    await check('diag-reuse', 'Ecosystem Reuse Engine', () => {
      const rec = this.registry.recommendReuse('database migration postgres', this.activeProjectId);
      if (rec.decision === 'CREATE') {
        throw new Error('Reuse Engine failed to match existing MULTI-DATABASE plugin.');
      }
      return `Matched decision=${rec.decision} (${rec.matchedComponents[0]?.id ?? 'none'}).`;
    });

    await check('diag-sec-scan', 'Static Security & Policy Scanner', () => {
      const hits = scanCodeSecurity('eval("x"); navigator.gpu.requestAdapter();', 'diag.ts');
      if (hits.length < 2) {
        throw new Error('Security scanner missed eval or WebGPU pattern.');
      }
      return `Flagged ${hits.length} unsafe pattern(s) as expected.`;
    });

    this.lastSelfTestResults = results;
    this.appendAudit({
      scope: this.activeScope,
      projectId: this.activeScope === 'project' ? this.activeProjectId : undefined,
      actorId: 'web-ai-testing',
      action: 'diagnostics.self_test',
      outcome: results.every((r) => r.status === 'verified') ? 'allowed' : 'error',
      detail: `Ran ${results.length} self-tests: ${results.filter((r) => r.status === 'verified').length} verified, ${results.filter((r) => r.status === 'failed').length} failed.`,
    });
    this.invalidate();
    return results;
  }

  async runLiveEvaluationSuite(): Promise<WebAiEvaluationBenchmark> {
    const tests = await this.runSelfTestDiagnostics();
    const passed = tests.filter((t) => t.status === 'verified').length;
    const score = Math.round((passed / Math.max(1, tests.length)) * 100);
    const evalRecord = this.engine.recordEvaluation({
      modelId: 'valdevra-web-planner-v1',
      suite: 'Live Ecosystem & Safety Self-Test Suite',
      score,
      maxScore: 100,
      status: passed === tests.length ? 'verified' : 'failed',
      details: `${passed}/${tests.length} real runtime checks verified (Compute, No-WebGPU, Redaction, Tokenizer, Reuse, Security Scanner).`,
    });
    this.invalidate();
    return evalRecord;
  }

  diagnoseError(rawError: string) {
    const safe = redactSecrets(rawError);
    return {
      ...this.intelligence.diagnoseError(safe.text),
      redactedInput: safe.text,
      redactedSecretsCount: safe.redactedCount,
    };
  }

  notify(message: string): void {
    try {
      this.api?.ui?.notify?.({ title: message, variant: 'default' });
    } catch {
      // Optional UI capability
    }
  }

  private appendAudit(entry: Omit<WebAiAuditEntry, 'id' | 'timestamp'>): void {
    const redacted = redactSecrets(entry.detail);
    this.audits.unshift({
      ...entry,
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      detail: redacted.text,
      timestamp: new Date().toISOString(),
    });
    if (this.audits.length > 200) {
      this.audits.length = 200;
    }
  }
}
