import type { ValdevraPluginAPI } from '@cmsvaldevra/sdk';
import type { AiPlatformSettings } from '../settings';
import { AI_PLATFORM_MODULES } from '../modules/catalog';
import type {
  A2aPeerConfig,
  AgentDefinition,
  AgentTeamDefinition,
  AiModuleHealthReport,
  AiModuleStateRecord,
  AiPlatformState,
  ApprovalRequest,
  ArtifactRecord,
  AuditEvent,
  AutomationRule,
  DeploymentTarget,
  EvaluationRunResult,
  EvaluationSuite,
  ExecutionPlan,
  ExecutionRecord,
  KnowledgeBase,
  KnowledgeDocument,
  KnowledgeSearchResult,
  McpServerConfig,
  MemoryEntry,
  MemoryScope,
  ModelProviderConfig,
  PlanTask,
  ToolContract,
  ToolExecutionResult,
  WorkflowDefinition,
  WorkspaceFile,
  WorkspaceProject,
} from './contracts';
import { createInitialAiPlatformState } from './defaults';
import { AiEventBus } from './eventBus';
import { parseSafeJson } from './ioValidation';
import { AiModuleRegistry, type ModuleOperationResult } from './moduleRegistry';
import {
  chunkDocumentText,
  executeNativeTool,
  runAgentExecution,
  runEvaluationSuite,
  runTeamExecution,
  runWorkflowExecution,
  searchKnowledgeBases,
  type NativeToolRuntimeDeps,
} from './runtimeEngine';
import { AiServiceContainer } from './serviceContainer';

const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;

const STORAGE_KEY = 'ai_platform_state_v1';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function looksLikeRawSecret(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^(sk-|AIza|ghp_|xoxb-|pk_live_|rk_live_)/i.test(trimmed);
}

export class AiPlatformController {
  readonly events = new AiEventBus(250);
  readonly services = new AiServiceContainer();
  readonly moduleRegistry: AiModuleRegistry;

  private state: AiPlatformState = createInitialAiPlatformState();
  private subscribers = new Set<() => void>();
  private hydrated = false;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotCache: AiPlatformState | null = null;
  private activeExecutions = 0;

  constructor(
    private readonly api: ValdevraPluginAPI,
    private readonly getSettings: () => AiPlatformSettings
  ) {
    this.moduleRegistry = new AiModuleRegistry(this.events, this.services, (moduleStates) => {
      this.state.moduleStates = moduleStates;
      this.schedulePersist();
      this.notifySubscribers();
    });
    this.moduleRegistry.registerAll(AI_PLATFORM_MODULES);
    this.moduleRegistry.hydrate({});
  }

  async hydrate(): Promise<void> {
    if (this.hydrated) return;
    try {
      const saved = await this.api.storage.get<Partial<AiPlatformState>>(STORAGE_KEY);
      if (saved && typeof saved === 'object') {
        const base = createInitialAiPlatformState();
        this.state = {
          ...base,
          ...saved,
          agents: Array.isArray(saved.agents) ? saved.agents : base.agents,
          teams: Array.isArray(saved.teams) ? saved.teams : base.teams,
          workflows: Array.isArray(saved.workflows) ? saved.workflows : base.workflows,
          providers: Array.isArray(saved.providers) ? saved.providers : base.providers,
          tools: Array.isArray(saved.tools) ? saved.tools : base.tools,
          executions: Array.isArray(saved.executions) ? saved.executions : base.executions,
          memory: Array.isArray(saved.memory) ? saved.memory : base.memory,
          knowledgeBases: Array.isArray(saved.knowledgeBases) ? saved.knowledgeBases : base.knowledgeBases,
          plans: Array.isArray(saved.plans) ? saved.plans : base.plans,
          artifacts: Array.isArray(saved.artifacts) ? saved.artifacts : base.artifacts,
          evaluationSuites: Array.isArray(saved.evaluationSuites) ? saved.evaluationSuites : base.evaluationSuites,
          evaluationResults: Array.isArray(saved.evaluationResults) ? saved.evaluationResults : base.evaluationResults,
          auditEvents: Array.isArray(saved.auditEvents) ? saved.auditEvents : base.auditEvents,
          approvals: Array.isArray(saved.approvals) ? saved.approvals : base.approvals,
          automations: Array.isArray(saved.automations) ? saved.automations : base.automations,
          deployments: Array.isArray(saved.deployments) ? saved.deployments : base.deployments,
          mcpServers: Array.isArray(saved.mcpServers) ? saved.mcpServers : base.mcpServers,
          a2aPeers: Array.isArray(saved.a2aPeers) ? saved.a2aPeers : base.a2aPeers,
          projects: Array.isArray(saved.projects) ? saved.projects : base.projects,
          marketplace: Array.isArray(saved.marketplace) ? saved.marketplace : base.marketplace,
        };
      }
    } catch (err) {
      this.api.logger.warn(
        'Failed to hydrate AI Platform storage; using initial state.',
        err instanceof Error ? err.message : String(err)
      );
    }

    this.moduleRegistry.hydrate(this.state.moduleStates);
    await this.moduleRegistry.bootEnabledModules();
    this.state.moduleStates = this.moduleRegistry.getAllStates();
    this.hydrated = true;
    this.recordAudit('system', 'platform:booted', 'valdevra-ai-agent-development-platform', 'info', 'Master plugin hydrated and enabled modules started.');
    this.notifySubscribers();
    await this.persistNow();
  }

  async shutdown(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    await this.moduleRegistry.shutdownAll();
    this.state.moduleStates = this.moduleRegistry.getAllStates();
    await this.persistNow();
    this.hydrated = false;
  }

  subscribe(listener: () => void): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  getSnapshot(): AiPlatformState {
    if (!this.snapshotCache) {
      this.snapshotCache = {
        ...this.state,
        moduleStates: this.moduleRegistry.getAllStates(),
      };
    }
    return this.snapshotCache;
  }

  getPlatformSettings(): AiPlatformSettings {
    return this.getSettings();
  }

  getActiveExecutionCount(): number {
    return this.activeExecutions;
  }

  isModuleActive(moduleId: string): boolean {
    return this.moduleRegistry.isActive(moduleId);
  }

  private getModuleConfigNumber(moduleId: string, key: string, fallback: number): number {
    const val = this.moduleRegistry.getState(moduleId)?.config?.[key];
    return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  }

  private getModuleConfigBool(moduleId: string, key: string, fallback: boolean): boolean {
    const val = this.moduleRegistry.getState(moduleId)?.config?.[key];
    return typeof val === 'boolean' ? val : fallback;
  }

  private makeBlockedExecution(
    targetType: ExecutionRecord['targetType'],
    targetId: string,
    targetName: string,
    input: string,
    reason: string
  ): ExecutionRecord {
    const now = new Date().toISOString();
    return {
      id: makeId('blk'),
      correlationId: makeId('cor'),
      traceId: makeId('trc'),
      targetType,
      targetId,
      targetName,
      state: 'cancelled',
      stateHistory: [
        { state: 'created', timestamp: now },
        { state: 'validating', timestamp: now, note: 'Checking platform runtime guards' },
        { state: 'cancelled', timestamp: now, note: reason },
      ],
      input,
      error: reason,
      steps: [
        {
          id: makeId('stp'),
          name: 'Runtime policy guard',
          kind: 'validation',
          status: 'failed',
          startedAt: now,
          durationMs: 0,
          error: reason,
        },
      ],
      tokensUsed: 0,
      estimatedCostUsd: 0,
      durationMs: 0,
      startedAt: now,
      finishedAt: now,
      providerMode: 'native-tools',
    };
  }

  private maybeQueueWaitingApproval(record: ExecutionRecord): void {
    if (record.state !== 'waiting') return;
    const alreadyPending = this.state.approvals.some(
      (a) => a.status === 'pending' && a.targetId === record.targetId
    );
    if (alreadyPending) return;
    const approvalTargetType: ApprovalRequest['targetType'] =
      record.targetType === 'workflow' ? 'workflow' : 'agent';
    this.requestApproval({
      title: `Approval needed: ${record.targetName}`,
      targetType: approvalTargetType,
      targetId: record.targetId,
      summary: record.output ?? `Execution ${record.id} paused waiting for operator approval.`,
    });
  }

  async updatePlatformSettings(patch: Partial<AiPlatformSettings>): Promise<void> {
    await this.api.settings.update(patch);
    this.recordAudit(
      this.getActorName(),
      'settings:updated',
      'platform-settings',
      'allowed',
      `Updated setting key(s): ${Object.keys(patch).join(', ')}`
    );
    this.notifySubscribers();
  }

  async setEmergencyStop(active: boolean): Promise<void> {
    await this.updatePlatformSettings({ emergencyStop: active });
    this.events.emit('security:emergency-stop', 'agent-security', { active });
    this.api.ui.notify({
      variant: active ? 'warning' : 'default',
      title: active ? 'Emergency Stop Enabled' : 'Emergency Stop Cleared',
      description: active
        ? 'All new agent, team, and workflow executions are blocked.'
        : 'AI Platform executions are permitted again.',
    });
  }

  canManage(): boolean {
    try {
      return this.api.auth.can('settings:write');
    } catch {
      return true;
    }
  }

  /* ── Module Manager Operations ────────────────────────────────────────── */
  async activateModule(moduleId: string, autoEnableDependencies = false): Promise<ModuleOperationResult> {
    const result = await this.moduleRegistry.activate(moduleId, { autoEnableDependencies });
    this.state.moduleStates = this.moduleRegistry.getAllStates();
    this.recordAudit(
      this.getActorName(),
      result.ok ? 'module:activated' : 'module:activate-blocked',
      moduleId,
      result.ok ? 'allowed' : 'blocked',
      result.ok ? `Activated: ${result.changedIds.join(', ') || moduleId}` : result.error ?? 'Blocked'
    );
    this.schedulePersist();
    this.notifySubscribers();
    return result;
  }

  async deactivateModule(moduleId: string, cascade = false): Promise<ModuleOperationResult> {
    const result = await this.moduleRegistry.deactivate(moduleId, { cascade });
    this.state.moduleStates = this.moduleRegistry.getAllStates();
    this.recordAudit(
      this.getActorName(),
      result.ok ? 'module:deactivated' : 'module:deactivate-blocked',
      moduleId,
      result.ok ? 'allowed' : 'blocked',
      result.ok ? `Deactivated: ${result.changedIds.join(', ') || moduleId}` : result.error ?? 'Blocked'
    );
    this.schedulePersist();
    this.notifySubscribers();
    return result;
  }

  updateModuleConfig(moduleId: string, patch: Record<string, boolean | number | string>): AiModuleStateRecord | undefined {
    const updated = this.moduleRegistry.updateConfig(moduleId, patch);
    if (updated) {
      this.state.moduleStates = this.moduleRegistry.getAllStates();
      this.recordAudit(
        this.getActorName(),
        'module:configured',
        moduleId,
        'allowed',
        `Updated config fields: ${Object.keys(patch).join(', ')}`
      );
      this.schedulePersist();
      this.notifySubscribers();
    }
    return updated;
  }

  async runModuleHealthCheck(moduleId: string): Promise<AiModuleHealthReport> {
    const report = await this.moduleRegistry.runHealthCheck(moduleId);
    this.state.moduleStates = this.moduleRegistry.getAllStates();
    this.schedulePersist();
    this.notifySubscribers();
    return report;
  }

  async runAllHealthChecks(): Promise<Record<string, AiModuleHealthReport>> {
    const reports = await this.moduleRegistry.runAllHealthChecks();
    this.state.moduleStates = this.moduleRegistry.getAllStates();
    this.schedulePersist();
    this.notifySubscribers();
    return reports;
  }

  /* ── Agents CRUD ──────────────────────────────────────────────────────── */
  saveAgent(input: Omit<AgentDefinition, 'id' | 'createdAt' | 'updatedAt' | 'version' | 'history'> & { id?: string; versionNote?: string }): AgentDefinition {
    const now = new Date().toISOString();
    const existingIdx = input.id ? this.state.agents.findIndex((a) => a.id === input.id) : -1;
    let saved: AgentDefinition;

    if (existingIdx >= 0) {
      const prev = this.state.agents[existingIdx]!;
      const nextVer = prev.version + 1;
      saved = {
        ...prev,
        ...input,
        id: prev.id,
        version: nextVer,
        createdAt: prev.createdAt,
        updatedAt: now,
        history: [
          { version: nextVer, updatedAt: now, note: input.versionNote?.trim() || 'Updated agent configuration' },
          ...prev.history,
        ].slice(0, 20),
      };
      this.state.agents = this.state.agents.map((a, idx) => (idx === existingIdx ? saved : a));
    } else {
      saved = {
        ...input,
        id: input.id || makeId('agent'),
        version: 1,
        createdAt: now,
        updatedAt: now,
        history: [{ version: 1, updatedAt: now, note: 'Created agent definition' }],
      };
      this.state.agents = [saved, ...this.state.agents];
    }

    this.recordAudit(this.getActorName(), 'agent:saved', saved.id, 'allowed', `Saved ${saved.name} v${saved.version}`);
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  cloneAgent(agentId: string): AgentDefinition | null {
    const source = this.state.agents.find((a) => a.id === agentId);
    if (!source) return null;
    const now = new Date().toISOString();
    const clone: AgentDefinition = {
      ...source,
      id: makeId('agent'),
      name: `${source.name} (Copy)`,
      slug: `${source.slug}-copy-${Date.now().toString(36).slice(-3)}`,
      status: 'draft',
      version: 1,
      createdAt: now,
      updatedAt: now,
      history: [{ version: 1, updatedAt: now, note: `Cloned from ${source.id}` }],
    };
    this.state.agents = [clone, ...this.state.agents];
    this.recordAudit(this.getActorName(), 'agent:cloned', clone.id, 'allowed', `Cloned from ${source.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return clone;
  }

  deleteAgent(agentId: string): void {
    this.state.agents = this.state.agents.filter((a) => a.id !== agentId);
    this.recordAudit(this.getActorName(), 'agent:deleted', agentId, 'info', 'Removed agent definition.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Teams CRUD ───────────────────────────────────────────────────────── */
  saveTeam(team: Omit<AgentTeamDefinition, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): AgentTeamDefinition {
    const now = new Date().toISOString();
    const existing = team.id ? this.state.teams.find((t) => t.id === team.id) : undefined;
    const saved: AgentTeamDefinition = existing
      ? { ...existing, ...team, id: existing.id, updatedAt: now }
      : { ...team, id: team.id || makeId('team'), createdAt: now, updatedAt: now };

    this.state.teams = existing
      ? this.state.teams.map((t) => (t.id === saved.id ? saved : t))
      : [saved, ...this.state.teams];
    this.recordAudit(this.getActorName(), 'team:saved', saved.id, 'allowed', `Saved team ${saved.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  deleteTeam(teamId: string): void {
    this.state.teams = this.state.teams.filter((t) => t.id !== teamId);
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Workflows CRUD ───────────────────────────────────────────────────── */
  saveWorkflow(wf: Omit<WorkflowDefinition, 'id' | 'createdAt' | 'updatedAt' | 'version'> & { id?: string }): WorkflowDefinition {
    const now = new Date().toISOString();
    const existing = wf.id ? this.state.workflows.find((w) => w.id === wf.id) : undefined;
    const saved: WorkflowDefinition = existing
      ? { ...existing, ...wf, id: existing.id, version: existing.version + 1, updatedAt: now }
      : { ...wf, id: wf.id || makeId('wf'), version: 1, createdAt: now, updatedAt: now };
    this.state.workflows = existing
      ? this.state.workflows.map((w) => (w.id === saved.id ? saved : w))
      : [saved, ...this.state.workflows];
    this.recordAudit(this.getActorName(), 'workflow:saved', saved.id, 'allowed', `Saved workflow ${saved.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  deleteWorkflow(workflowId: string): void {
    this.state.workflows = this.state.workflows.filter((w) => w.id !== workflowId);
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Execution Engine ─────────────────────────────────────────────────── */
  async executeAgent(agentId: string, input: string, options?: { preApproved?: boolean }): Promise<ExecutionRecord> {
    const agent = this.state.agents.find((a) => a.id === agentId);
    if (!agent) {
      throw new Error(`Agent "${agentId}" not found.`);
    }
    const settings = this.getSettings();
    if (!this.isModuleActive('agent-runtime')) {
      const blocked = this.makeBlockedExecution(
        'agent',
        agent.id,
        agent.name,
        input,
        'Module "agent-runtime" is inactive. Activate it in Module Manager to execute agents.'
      );
      this.pushExecution(blocked);
      return blocked;
    }
    if (this.activeExecutions >= (settings.maxConcurrentExecutions || 4)) {
      const blocked = this.makeBlockedExecution(
        'agent',
        agent.id,
        agent.name,
        input,
        `Concurrency limit reached (${settings.maxConcurrentExecutions} active run(s)). Wait for an active execution to finish.`
      );
      this.pushExecution(blocked);
      return blocked;
    }

    this.activeExecutions += 1;
    this.notifySubscribers();
    try {
      const record = await runAgentExecution({
        agent,
        input,
        tools: this.state.tools,
        knowledgeBases: this.state.knowledgeBases,
        emergencyStop: settings.emergencyStop,
        requireApprovalForExternal:
          settings.requireApprovalForExternalTools &&
          this.getModuleConfigBool('agent-security', 'requireApprovals', true),
        preApproved: options?.preApproved,
        timeoutMs: settings.defaultExecutionTimeoutMs,
        deps: this.getToolDeps(),
      });
      this.pushExecution(record);
      this.maybeQueueWaitingApproval(record);
      return record;
    } finally {
      this.activeExecutions = Math.max(0, this.activeExecutions - 1);
      this.notifySubscribers();
    }
  }

  async executeTeam(teamId: string, input: string, options?: { preApproved?: boolean }): Promise<ExecutionRecord> {
    const team = this.state.teams.find((t) => t.id === teamId);
    if (!team) {
      throw new Error(`Team "${teamId}" not found.`);
    }
    const settings = this.getSettings();
    if (!this.isModuleActive('agent-runtime') || !this.isModuleActive('multi-agent')) {
      const blocked = this.makeBlockedExecution(
        'team',
        team.id,
        team.name,
        input,
        'Module "multi-agent" (and "agent-runtime") must be active to run agent teams.'
      );
      this.pushExecution(blocked);
      return blocked;
    }
    if (this.activeExecutions >= (settings.maxConcurrentExecutions || 4)) {
      const blocked = this.makeBlockedExecution(
        'team',
        team.id,
        team.name,
        input,
        `Concurrency limit reached (${settings.maxConcurrentExecutions} active run(s)).`
      );
      this.pushExecution(blocked);
      return blocked;
    }

    const moduleDepth = this.getModuleConfigNumber('multi-agent', 'maxDelegationDepth', settings.maxDelegationDepth || 4);
    const effectiveMaxDepth = Math.max(1, Math.min(settings.maxDelegationDepth || 4, moduleDepth));

    this.activeExecutions += 1;
    this.notifySubscribers();
    try {
      const record = await runTeamExecution({
        team,
        agents: this.state.agents,
        input,
        tools: this.state.tools,
        knowledgeBases: this.state.knowledgeBases,
        emergencyStop: settings.emergencyStop,
        requireApprovalForExternal:
          settings.requireApprovalForExternalTools &&
          this.getModuleConfigBool('agent-security', 'requireApprovals', true),
        maxDelegationDepth: effectiveMaxDepth,
        timeoutMs: settings.defaultExecutionTimeoutMs,
        preApproved: options?.preApproved,
        deps: this.getToolDeps(),
      });
      this.pushExecution(record);
      this.maybeQueueWaitingApproval(record);
      return record;
    } finally {
      this.activeExecutions = Math.max(0, this.activeExecutions - 1);
      this.notifySubscribers();
    }
  }

  async executeWorkflow(workflowId: string, input: string, options?: { preApproved?: boolean }): Promise<ExecutionRecord> {
    const workflow = this.state.workflows.find((w) => w.id === workflowId);
    if (!workflow) {
      throw new Error(`Workflow "${workflowId}" not found.`);
    }
    const settings = this.getSettings();
    if (!this.isModuleActive('agent-runtime') || !this.isModuleActive('workflow-studio')) {
      const blocked = this.makeBlockedExecution(
        'workflow',
        workflow.id,
        workflow.name,
        input,
        'Module "workflow-studio" (and "agent-runtime") must be active to run workflows.'
      );
      this.pushExecution(blocked);
      return blocked;
    }
    if (this.activeExecutions >= (settings.maxConcurrentExecutions || 4)) {
      const blocked = this.makeBlockedExecution(
        'workflow',
        workflow.id,
        workflow.name,
        input,
        `Concurrency limit reached (${settings.maxConcurrentExecutions} active run(s)).`
      );
      this.pushExecution(blocked);
      return blocked;
    }

    const maxNodesPerRun = Math.max(1, this.getModuleConfigNumber('workflow-studio', 'maxNodesPerRun', 50));

    this.activeExecutions += 1;
    this.notifySubscribers();
    try {
      const record = await runWorkflowExecution({
        workflow,
        input,
        agents: this.state.agents,
        tools: this.state.tools,
        knowledgeBases: this.state.knowledgeBases,
        emergencyStop: settings.emergencyStop,
        requireApprovalForExternal:
          settings.requireApprovalForExternalTools &&
          this.getModuleConfigBool('agent-security', 'requireApprovals', true),
        maxNodesPerRun,
        timeoutMs: settings.defaultExecutionTimeoutMs,
        preApproved: options?.preApproved,
        deps: this.getToolDeps(),
      });
      this.pushExecution(record);
      this.maybeQueueWaitingApproval(record);
      return record;
    } finally {
      this.activeExecutions = Math.max(0, this.activeExecutions - 1);
      this.notifySubscribers();
    }
  }

  async testTool(toolId: string, args: Record<string, unknown>): Promise<ToolExecutionResult> {
    const tool = this.state.tools.find((t) => t.id === toolId);
    if (!tool) {
      return { toolId, ok: false, output: null, error: `Tool "${toolId}" not found.`, durationMs: 0 };
    }
    const result = await executeNativeTool(tool, args, this.getToolDeps());
    this.recordAudit(
      this.getActorName(),
      'tool:tested',
      toolId,
      result.ok ? 'allowed' : 'error',
      result.ok ? `Executed in ${result.durationMs}ms` : result.error ?? 'Error'
    );
    this.schedulePersist();
    this.notifySubscribers();
    return result;
  }

  /* ── Tools CRUD ───────────────────────────────────────────────────────── */
  saveTool(tool: Omit<ToolContract, 'createdAt'> & { createdAt?: string }): ToolContract {
    const saved: ToolContract = {
      ...tool,
      createdAt: tool.createdAt || new Date().toISOString(),
    };
    const exists = this.state.tools.some((t) => t.id === saved.id);
    this.state.tools = exists
      ? this.state.tools.map((t) => (t.id === saved.id ? saved : t))
      : [...this.state.tools, saved];
    this.recordAudit(this.getActorName(), 'tool:saved', saved.id, 'allowed', `Saved tool ${saved.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  toggleTool(toolId: string, enabled: boolean): void {
    this.state.tools = this.state.tools.map((t) => (t.id === toolId ? { ...t, enabled } : t));
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteTool(toolId: string): { ok: boolean; error?: string } {
    const tool = this.state.tools.find((t) => t.id === toolId);
    if (!tool) return { ok: false, error: 'Tool not found.' };
    if (tool.kind === 'builtin') {
      return { ok: false, error: 'Built-in native tools cannot be deleted; disable them instead.' };
    }
    this.state.tools = this.state.tools.filter((t) => t.id !== toolId);
    this.recordAudit(this.getActorName(), 'tool:deleted', toolId, 'info', `Deleted custom tool ${tool.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return { ok: true };
  }

  /* ── Providers (Secret-Ref Safe) ──────────────────────────────────────── */
  updateProvider(providerId: string, patch: Partial<ModelProviderConfig>): { ok: boolean; error?: string } {
    if (patch.envSecretRef && looksLikeRawSecret(patch.envSecretRef)) {
      this.recordAudit(
        this.getActorName(),
        'security:secret-blocked',
        providerId,
        'blocked',
        'Blocked raw secret value in envSecretRef field. Use an environment variable name instead.'
      );
      this.notifySubscribers();
      return {
        ok: false,
        error: 'Do not enter raw API keys here. Provide a server-side environment variable name (e.g. OPENAI_API_KEY).',
      };
    }

    this.state.providers = this.state.providers.map((p) => {
      if (p.id !== providerId) return p;
      const next = { ...p, ...patch, lastCheckedAt: new Date().toISOString() };
      next.status = next.envSecretRef.trim() && next.enabled ? 'env-ref-set' : 'unconfigured';
      return next;
    });
    this.recordAudit(this.getActorName(), 'provider:updated', providerId, 'allowed', 'Updated provider configuration reference.');
    this.schedulePersist();
    this.notifySubscribers();
    return { ok: true };
  }

  /* ── Memory ───────────────────────────────────────────────────────────── */
  addMemoryEntry(entry: Omit<MemoryEntry, 'id' | 'createdAt'>): MemoryEntry {
    const saved: MemoryEntry = {
      ...entry,
      id: makeId('mem'),
      createdAt: new Date().toISOString(),
    };
    this.state.memory = [saved, ...this.state.memory].slice(0, 200);
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  updateMemoryEntry(
    id: string,
    patch: Partial<Pick<MemoryEntry, 'scope' | 'namespace' | 'key' | 'value' | 'tags'>>
  ): MemoryEntry | null {
    const idx = this.state.memory.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const updated: MemoryEntry = {
      ...this.state.memory[idx],
      ...patch,
    };
    const next = [...this.state.memory];
    next[idx] = updated;
    this.state.memory = next;
    this.schedulePersist();
    this.notifySubscribers();
    return updated;
  }

  deleteMemoryEntry(id: string): void {
    this.state.memory = this.state.memory.filter((m) => m.id !== id);
    this.schedulePersist();
    this.notifySubscribers();
  }

  clearMemory(scope?: MemoryScope): void {
    this.state.memory = scope ? this.state.memory.filter((m) => m.scope !== scope) : [];
    this.recordAudit(this.getActorName(), 'memory:cleared', scope ?? 'all', 'info', 'Cleared memory entries.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Knowledge & RAG ──────────────────────────────────────────────────── */
  createKnowledgeBase(name: string, description: string, chunkSize?: number, chunkOverlap = 80): KnowledgeBase {
    const defaultSize = this.getModuleConfigNumber('knowledge', 'defaultChunkSize', 480);
    const safeChunkSize = Math.max(120, Math.min(2000, chunkSize ?? defaultSize));
    const safeOverlap = Math.max(0, Math.min(safeChunkSize - 40, chunkOverlap));
    const now = new Date().toISOString();
    const kb: KnowledgeBase = {
      id: makeId('kb'),
      name,
      description,
      chunkSize: safeChunkSize,
      chunkOverlap: safeOverlap,
      documents: [],
      chunks: [],
      createdAt: now,
      updatedAt: now,
    };
    this.state.knowledgeBases = [kb, ...this.state.knowledgeBases];
    this.schedulePersist();
    this.notifySubscribers();
    return kb;
  }

  ingestDocument(baseId: string, title: string, source: string, content: string): KnowledgeDocument | null {
    const kb = this.state.knowledgeBases.find((k) => k.id === baseId);
    if (!kb) return null;
    const now = new Date().toISOString();
    const docId = makeId('doc');
    const chunks = chunkDocumentText(docId, title, content, kb.chunkSize, kb.chunkOverlap);
    const doc: KnowledgeDocument = {
      id: docId,
      baseId,
      title,
      source: source.trim() || `manual://${docId}`,
      content,
      version: 1,
      chunkCount: chunks.length,
      createdAt: now,
      updatedAt: now,
    };
    kb.documents = [doc, ...kb.documents];
    kb.chunks = [...kb.chunks, ...chunks];
    kb.updatedAt = now;
    this.recordAudit(this.getActorName(), 'knowledge:ingested', docId, 'allowed', `Ingested "${title}" (${chunks.length} chunks).`);
    this.schedulePersist();
    this.notifySubscribers();
    return doc;
  }

  deleteDocument(baseId: string, docId: string): void {
    this.state.knowledgeBases = this.state.knowledgeBases.map((kb) => {
      if (kb.id !== baseId) return kb;
      return {
        ...kb,
        documents: kb.documents.filter((d) => d.id !== docId),
        chunks: kb.chunks.filter((c) => c.documentId !== docId),
        updatedAt: new Date().toISOString(),
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteKnowledgeBase(baseId: string): void {
    this.state.knowledgeBases = this.state.knowledgeBases.filter((kb) => kb.id !== baseId);
    this.recordAudit(this.getActorName(), 'knowledge:kb-deleted', baseId, 'info', 'Removed knowledge base.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  async importCmsContentToKnowledgeBase(baseId: string): Promise<number> {
    const kb = this.state.knowledgeBases.find((k) => k.id === baseId);
    if (!kb) return 0;
    let imported = 0;
    try {
      const types = this.api.content.listContentTypes();
      for (const t of types) {
        const entries = await this.api.content.query(t.id);
        for (const e of entries) {
          const source = `cms://${t.id}/${e.slug}`;
          if (kb.documents.some((d) => d.source === source)) continue;
          const body = [
            e.title,
            e.slug,
            e.fields ? JSON.stringify(e.fields) : '',
          ]
            .filter(Boolean)
            .join('\n\n');
          this.ingestDocument(baseId, e.title, source, body);
          imported += 1;
        }
      }
    } catch (err) {
      this.api.logger.warn(
        'Failed to import CMS content into knowledge base.',
        err instanceof Error ? err.message : String(err)
      );
    }
    return imported;
  }

  queryKnowledge(query: string, baseIds?: string[]): KnowledgeSearchResult[] {
    return searchKnowledgeBases(this.state.knowledgeBases, query, { baseIds, limit: 8 });
  }

  /* ── Artifacts ────────────────────────────────────────────────────────── */
  saveArtifact(input: Omit<ArtifactRecord, 'id' | 'createdAt' | 'sizeBytes' | 'version'>): ArtifactRecord {
    const saved: ArtifactRecord = {
      ...input,
      id: makeId('art'),
      version: 1,
      sizeBytes: new TextEncoder().encode(input.content).byteLength,
      createdAt: new Date().toISOString(),
    };
    this.state.artifacts = [saved, ...this.state.artifacts].slice(0, 100);
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  updateArtifact(id: string, patch: { name?: string; content?: string; kind?: ArtifactRecord['kind'] }): void {
    this.state.artifacts = this.state.artifacts.map((a) => {
      if (a.id !== id) return a;
      const content = patch.content !== undefined ? patch.content : a.content;
      return {
        ...a,
        ...patch,
        content,
        version: a.version + 1,
        sizeBytes: new TextEncoder().encode(content).byteLength,
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteArtifact(id: string): void {
    this.state.artifacts = this.state.artifacts.filter((a) => a.id !== id);
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Evaluations ──────────────────────────────────────────────────────── */
  saveEvaluationSuite(suite: Omit<EvaluationSuite, 'id' | 'createdAt'> & { id?: string }): EvaluationSuite {
    const saved: EvaluationSuite = {
      ...suite,
      id: suite.id || makeId('eval'),
      createdAt: new Date().toISOString(),
    };
    const exists = this.state.evaluationSuites.some((s) => s.id === saved.id);
    this.state.evaluationSuites = exists
      ? this.state.evaluationSuites.map((s) => (s.id === saved.id ? saved : s))
      : [saved, ...this.state.evaluationSuites];
    this.schedulePersist();
    this.notifySubscribers();
    return saved;
  }

  deleteEvaluationSuite(suiteId: string): void {
    this.state.evaluationSuites = this.state.evaluationSuites.filter((s) => s.id !== suiteId);
    this.recordAudit(this.getActorName(), 'evaluation:deleted', suiteId, 'info', 'Removed evaluation suite.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  async runEvaluation(suiteId: string): Promise<EvaluationRunResult> {
    const suite = this.state.evaluationSuites.find((s) => s.id === suiteId);
    if (!suite) throw new Error(`Evaluation suite "${suiteId}" not found.`);
    const result = await runEvaluationSuite({
      suite,
      agents: this.state.agents,
      tools: this.state.tools,
      knowledgeBases: this.state.knowledgeBases,
      deps: this.getToolDeps(),
    });
    this.state.evaluationResults = [result, ...this.state.evaluationResults].slice(0, 50);
    this.recordAudit(
      this.getActorName(),
      'evaluation:completed',
      suite.id,
      result.failed === 0 ? 'allowed' : 'error',
      `${suite.name}: ${result.passed}/${result.total} passed (${result.scorePercent}%)`
    );
    this.schedulePersist();
    this.notifySubscribers();
    return result;
  }

  /* ── Automations / Deployments / MCP / A2A / Projects / Marketplace ───── */
  saveAutomation(rule: Omit<AutomationRule, 'id' | 'createdAt'> & { id?: string }): void {
    const saved: AutomationRule = {
      ...rule,
      id: rule.id || makeId('auto'),
      createdAt: new Date().toISOString(),
    };
    this.state.automations = [saved, ...this.state.automations.filter((a) => a.id !== saved.id)];
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteAutomation(id: string): void {
    this.state.automations = this.state.automations.filter((a) => a.id !== id);
    this.schedulePersist();
    this.notifySubscribers();
  }

  async runAutomationNow(id: string): Promise<ExecutionRecord | null> {
    const rule = this.state.automations.find((a) => a.id === id);
    if (!rule) return null;
    const record =
      rule.targetType === 'workflow'
        ? await this.executeWorkflow(rule.targetId, rule.inputPayload)
        : await this.executeAgent(rule.targetId, rule.inputPayload);
    this.state.automations = this.state.automations.map((a) =>
      a.id === id ? { ...a, lastRunAt: new Date().toISOString() } : a
    );
    this.schedulePersist();
    this.notifySubscribers();
    return record;
  }

  saveDeployment(target: Omit<DeploymentTarget, 'id' | 'createdAt'> & { id?: string }): void {
    const saved: DeploymentTarget = {
      ...target,
      id: target.id || makeId('dep'),
      createdAt: new Date().toISOString(),
    };
    this.state.deployments = [saved, ...this.state.deployments.filter((d) => d.id !== saved.id)];
    this.recordAudit(this.getActorName(), 'deployment:saved', saved.id, 'allowed', `Saved deployment ${saved.name} (${saved.environment})`);
    this.schedulePersist();
    this.notifySubscribers();
  }

  markDeploymentExported(id: string): void {
    this.state.deployments = this.state.deployments.map((d) =>
      d.id === id ? { ...d, status: 'exported', lastExportedAt: new Date().toISOString() } : d
    );
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteDeployment(id: string): void {
    this.state.deployments = this.state.deployments.filter((d) => d.id !== id);
    this.recordAudit(this.getActorName(), 'deployment:deleted', id, 'info', 'Removed deployment target.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Planning Engine CRUD ─────────────────────────────────────────────── */
  createPlan(goal: string, tasks?: PlanTask[]): ExecutionPlan {
    const now = new Date().toISOString();
    const trimmed = goal.trim();
    const defaultAgentId = this.state.agents[0]?.id;
    const starterTasks: PlanTask[] = [
      {
        id: makeId('task'),
        title: `Define scope and input contract for: ${trimmed.slice(0, 60)}`,
        dependsOn: [],
        status: 'completed',
        assignedAgentId: defaultAgentId,
        decisionNote: 'Initialized by Planning Engine goal decomposition.',
      },
      {
        id: makeId('task'),
        title: 'Gather context from CMS content & Knowledge Bases',
        dependsOn: [],
        status: 'pending',
        assignedAgentId: defaultAgentId,
      },
      {
        id: makeId('task'),
        title: 'Execute agent/workflow steps with tool validation',
        dependsOn: [],
        status: 'pending',
        assignedAgentId: defaultAgentId,
      },
      {
        id: makeId('task'),
        title: 'Run deterministic evaluation assertions & publish artifact',
        dependsOn: [],
        status: 'pending',
        assignedAgentId: defaultAgentId,
      },
    ];
    const generatedTasks: PlanTask[] =
      tasks && tasks.length > 0
        ? tasks
        : starterTasks.map((task, idx, list) =>
            idx === 0 ? task : { ...task, dependsOn: [list[idx - 1]!.id] }
          );

    const plan: ExecutionPlan = {
      id: makeId('plan'),
      goal: trimmed,
      tasks: generatedTasks,
      createdAt: now,
      updatedAt: now,
    };
    this.state.plans = [plan, ...this.state.plans];
    this.recordAudit(this.getActorName(), 'plan:created', plan.id, 'allowed', `Created plan (${plan.tasks.length} tasks).`);
    this.schedulePersist();
    this.notifySubscribers();
    return plan;
  }

  addPlanTask(planId: string, title: string, dependsOn: string[] = [], assignedAgentId?: string): void {
    const now = new Date().toISOString();
    this.state.plans = this.state.plans.map((p) => {
      if (p.id !== planId) return p;
      const newTask: PlanTask = {
        id: makeId('task'),
        title: title.trim(),
        dependsOn,
        status: 'pending',
        assignedAgentId,
      };
      return { ...p, updatedAt: now, tasks: [...p.tasks, newTask] };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  updatePlanTask(planId: string, taskId: string, patch: Partial<PlanTask>): void {
    const now = new Date().toISOString();
    this.state.plans = this.state.plans.map((p) => {
      if (p.id !== planId) return p;
      return {
        ...p,
        updatedAt: now,
        tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  deletePlanTask(planId: string, taskId: string): void {
    const now = new Date().toISOString();
    this.state.plans = this.state.plans.map((p) => {
      if (p.id !== planId) return p;
      return {
        ...p,
        updatedAt: now,
        tasks: p.tasks
          .filter((t) => t.id !== taskId)
          .map((t) => ({ ...t, dependsOn: t.dependsOn.filter((d) => d !== taskId) })),
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  deletePlan(planId: string): void {
    this.state.plans = this.state.plans.filter((p) => p.id !== planId);
    this.recordAudit(this.getActorName(), 'plan:deleted', planId, 'info', 'Removed execution plan.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Approvals & Security Queue ───────────────────────────────────────── */
  requestApproval(input: Omit<ApprovalRequest, 'id' | 'status' | 'requestedAt'>): ApprovalRequest {
    const req: ApprovalRequest = {
      ...input,
      id: makeId('apr'),
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };
    this.state.approvals = [req, ...this.state.approvals].slice(0, 100);
    this.recordAudit(this.getActorName(), 'approval:requested', req.targetId, 'info', req.title);
    this.schedulePersist();
    this.notifySubscribers();
    return req;
  }

  resolveApproval(id: string, status: 'approved' | 'rejected'): void {
    const now = new Date().toISOString();
    const actor = this.getActorName();
    this.state.approvals = this.state.approvals.map((a) =>
      a.id === id ? { ...a, status, resolvedAt: now, resolvedBy: actor } : a
    );
    this.recordAudit(actor, `approval:${status}`, id, status === 'approved' ? 'allowed' : 'blocked', `Operator ${status} request ${id}.`);
    this.schedulePersist();
    this.notifySubscribers();
  }

  clearExecutions(): void {
    this.state.executions = [];
    this.recordAudit(this.getActorName(), 'executions:cleared', 'agent-runtime', 'info', 'Cleared execution history.');
    this.schedulePersist();
    this.notifySubscribers();
  }

  /* ── Workspace Snapshot Export / Import ───────────────────────────────── */
  exportWorkspaceSnapshot(): string {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: this.state.schemaVersion,
        state: {
          ...this.state,
          providers: this.state.providers.map((p) => ({
            ...p,
            envSecretRef: looksLikeRawSecret(p.envSecretRef) ? '' : p.envSecretRef,
          })),
          mcpServers: this.state.mcpServers.map((s) => ({
            ...s,
            authEnvRef: s.authEnvRef && looksLikeRawSecret(s.authEnvRef) ? '' : s.authEnvRef,
          })),
          a2aPeers: this.state.a2aPeers.map((peer) => ({
            ...peer,
            authEnvRef: peer.authEnvRef && looksLikeRawSecret(peer.authEnvRef) ? '' : peer.authEnvRef,
          })),
        },
      },
      null,
      2
    );
  }

  importWorkspaceSnapshot(rawJson: string): { ok: boolean; error?: string } {
    if (rawJson.length > MAX_SNAPSHOT_BYTES) {
      return { ok: false, error: 'Snapshot JSON exceeds the 5 MB size limit.' };
    }
    try {
      const safeParsed = parseSafeJson(rawJson);
      if (!safeParsed.ok) {
        return { ok: false, error: `Import blocked: ${safeParsed.error}` };
      }
      const parsed = safeParsed.value as { state?: Partial<AiPlatformState> };
      const incoming = parsed?.state ?? (parsed as Partial<AiPlatformState>);
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return { ok: false, error: 'Snapshot JSON must contain a valid state object.' };
      }

      const arrayKeys: Array<keyof AiPlatformState> = [
        'agents',
        'teams',
        'workflows',
        'providers',
        'tools',
        'executions',
        'memory',
        'knowledgeBases',
        'plans',
        'artifacts',
        'evaluationSuites',
        'evaluationResults',
        'auditEvents',
        'approvals',
        'automations',
        'deployments',
        'mcpServers',
        'a2aPeers',
        'projects',
        'marketplace',
      ];

      for (const key of arrayKeys) {
        const value = incoming[key];
        if (value !== undefined && (!Array.isArray(value) || value.some((item) => !item || typeof item !== 'object' || Array.isArray(item)))) {
          return {
            ok: false,
            error: `Import blocked: field "${key}" must be an array of objects.`,
          };
        }
      }

      if (Array.isArray(incoming.providers)) {
        for (const p of incoming.providers) {
          if (p.envSecretRef && looksLikeRawSecret(p.envSecretRef)) {
            return {
              ok: false,
              error: 'Import blocked: raw API key detected in provider envSecretRef. Replace with an env variable name.',
            };
          }
        }
      }
      if (Array.isArray(incoming.mcpServers)) {
        for (const s of incoming.mcpServers) {
          if (s.authEnvRef && looksLikeRawSecret(s.authEnvRef)) {
            return {
              ok: false,
              error: 'Import blocked: raw API key detected in MCP server authEnvRef. Replace with an env variable name.',
            };
          }
        }
      }
      if (Array.isArray(incoming.a2aPeers)) {
        for (const peer of incoming.a2aPeers) {
          if (peer.authEnvRef && looksLikeRawSecret(peer.authEnvRef)) {
            return {
              ok: false,
              error: 'Import blocked: raw API key detected in A2A peer authEnvRef. Replace with an env variable name.',
            };
          }
        }
      }

      const base = createInitialAiPlatformState();
      this.state = {
        ...base,
        ...this.state,
        ...incoming,
        agents: Array.isArray(incoming.agents) ? incoming.agents : this.state.agents,
        teams: Array.isArray(incoming.teams) ? incoming.teams : this.state.teams,
        workflows: Array.isArray(incoming.workflows) ? incoming.workflows : this.state.workflows,
        providers: Array.isArray(incoming.providers) ? incoming.providers : this.state.providers,
        tools: Array.isArray(incoming.tools) ? incoming.tools : this.state.tools,
        executions: Array.isArray(incoming.executions) ? incoming.executions : this.state.executions,
        memory: Array.isArray(incoming.memory) ? incoming.memory : this.state.memory,
        knowledgeBases: Array.isArray(incoming.knowledgeBases) ? incoming.knowledgeBases : this.state.knowledgeBases,
        plans: Array.isArray(incoming.plans) ? incoming.plans : this.state.plans,
        artifacts: Array.isArray(incoming.artifacts) ? incoming.artifacts : this.state.artifacts,
        evaluationSuites: Array.isArray(incoming.evaluationSuites) ? incoming.evaluationSuites : this.state.evaluationSuites,
        evaluationResults: Array.isArray(incoming.evaluationResults) ? incoming.evaluationResults : this.state.evaluationResults,
        auditEvents: Array.isArray(incoming.auditEvents) ? incoming.auditEvents : this.state.auditEvents,
        approvals: Array.isArray(incoming.approvals) ? incoming.approvals : this.state.approvals,
        automations: Array.isArray(incoming.automations) ? incoming.automations : this.state.automations,
        deployments: Array.isArray(incoming.deployments) ? incoming.deployments : this.state.deployments,
        mcpServers: Array.isArray(incoming.mcpServers) ? incoming.mcpServers : this.state.mcpServers,
        a2aPeers: Array.isArray(incoming.a2aPeers) ? incoming.a2aPeers : this.state.a2aPeers,
        projects: Array.isArray(incoming.projects) ? incoming.projects : this.state.projects,
        marketplace: Array.isArray(incoming.marketplace) ? incoming.marketplace : this.state.marketplace,
        moduleStates: this.moduleRegistry.getAllStates(),
      };
      this.recordAudit(this.getActorName(), 'storage:imported', 'ai_platform_state_v1', 'allowed', 'Imported validated workspace snapshot.');
      this.schedulePersist();
      this.notifySubscribers();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: `Invalid snapshot JSON: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  saveMcpServer(server: Omit<McpServerConfig, 'id' | 'createdAt'>): { ok: boolean; error?: string } {
    if (server.authEnvRef && looksLikeRawSecret(server.authEnvRef)) {
      this.recordAudit(
        this.getActorName(),
        'security:secret-blocked',
        server.name,
        'blocked',
        'Blocked raw secret value in MCP authEnvRef field.'
      );
      this.notifySubscribers();
      return {
        ok: false,
        error: 'Do not enter raw API keys here. Provide an environment variable name (e.g. MCP_API_TOKEN).',
      };
    }
    const saved: McpServerConfig = {
      ...server,
      id: makeId('mcp'),
      createdAt: new Date().toISOString(),
    };
    this.state.mcpServers = [saved, ...this.state.mcpServers];
    this.recordAudit(this.getActorName(), 'mcp:saved', saved.id, 'allowed', `Registered MCP server ${saved.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return { ok: true };
  }

  deleteMcpServer(id: string): void {
    this.state.mcpServers = this.state.mcpServers.filter((s) => s.id !== id);
    this.schedulePersist();
    this.notifySubscribers();
  }

  saveA2aPeer(peer: Omit<A2aPeerConfig, 'id' | 'createdAt'>): { ok: boolean; error?: string } {
    if (peer.authEnvRef && looksLikeRawSecret(peer.authEnvRef)) {
      this.recordAudit(
        this.getActorName(),
        'security:secret-blocked',
        peer.name,
        'blocked',
        'Blocked raw secret value in A2A authEnvRef field.'
      );
      this.notifySubscribers();
      return {
        ok: false,
        error: 'Do not enter raw API keys here. Provide an environment variable name (e.g. A2A_PEER_TOKEN).',
      };
    }
    const saved: A2aPeerConfig = {
      ...peer,
      id: makeId('a2a'),
      createdAt: new Date().toISOString(),
    };
    this.state.a2aPeers = [saved, ...this.state.a2aPeers];
    this.recordAudit(this.getActorName(), 'a2a:saved', saved.id, 'allowed', `Registered A2A peer ${saved.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return { ok: true };
  }

  deleteA2aPeer(id: string): void {
    this.state.a2aPeers = this.state.a2aPeers.filter((p) => p.id !== id);
    this.schedulePersist();
    this.notifySubscribers();
  }

  updateProjectFile(projectId: string, filePath: string, content: string): void {
    const now = new Date().toISOString();
    this.state.projects = this.state.projects.map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        updatedAt: now,
        files: p.files.map((f) => (f.path === filePath ? { ...f, content, updatedAt: now } : f)),
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  createProject(name: string, description: string): WorkspaceProject {
    const now = new Date().toISOString();
    const project: WorkspaceProject = {
      id: makeId('proj'),
      name,
      description,
      files: [
        {
          path: 'src/index.ts',
          language: 'typescript',
          content: `import { Agent } from '@valdevra/agents';\n\nexport const agent = new Agent({\n  name: ${JSON.stringify(name)},\n  role: 'Assistant',\n  goal: ${JSON.stringify(description || 'Execute project workflow.')},\n  tools: [],\n});\n`,
          updatedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    this.state.projects = [project, ...this.state.projects];
    this.schedulePersist();
    this.notifySubscribers();
    return project;
  }

  addProjectFile(projectId: string, filePath: string, language: WorkspaceFile['language'], content = ''): void {
    const now = new Date().toISOString();
    const cleanPath = filePath.trim().replace(/^\/+/, '');
    if (!cleanPath) return;
    this.state.projects = this.state.projects.map((p) => {
      if (p.id !== projectId) return p;
      if (p.files.some((f) => f.path === cleanPath)) return p;
      return {
        ...p,
        updatedAt: now,
        files: [...p.files, { path: cleanPath, language, content, updatedAt: now }],
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteProjectFile(projectId: string, filePath: string): void {
    const now = new Date().toISOString();
    this.state.projects = this.state.projects.map((p) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        updatedAt: now,
        files: p.files.filter((f) => f.path !== filePath),
      };
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  deleteProject(projectId: string): void {
    this.state.projects = this.state.projects.filter((p) => p.id !== projectId);
    this.schedulePersist();
    this.notifySubscribers();
  }

  installMarketplaceTemplate(extensionId: string): { ok: boolean; error?: string } {
    const ext = this.state.marketplace.find((m) => m.id === extensionId);
    if (!ext) return { ok: false, error: 'Extension not found.' };
    if (ext.installed) return { ok: true };
    const requireVerified = this.getModuleConfigBool('marketplace', 'requireVerifiedTemplates', true);
    if (requireVerified && !ext.verified) {
      this.recordAudit(
        this.getActorName(),
        'marketplace:blocked',
        ext.id,
        'blocked',
        `Blocked unverified extension "${ext.name}" due to marketplace policy.`
      );
      this.notifySubscribers();
      return {
        ok: false,
        error: `"${ext.name}" is unverified. Disable "Require Verified Extensions" in Module Manager to allow installation.`,
      };
    }
    this.saveAgent({
      name: ext.name.replace(' Template', ''),
      slug: ext.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase(),
      role: 'Installed Template Agent',
      goal: ext.description,
      instructions: `Follow scoped permissions: ${ext.permissions.join(', ') || 'none'}.`,
      constraints: ['Imported from controlled Marketplace catalog.'],
      model: { providerId: 'native-runtime', modelId: 'native-tools-v1', temperature: 0.2, maxTokens: 1024 },
      toolIds: ext.id === 'mkt_seo_auditor' ? ['cms.content.search', 'text.transform'] : ['json.validate'],
      memoryScope: 'working',
      knowledgeBaseIds: [],
      inputSchema: '{}',
      outputSchema: '{}',
      tags: ['marketplace', 'template'],
      status: 'draft',
      requireApproval: false,
      timeoutMs: 15000,
      maxSteps: 6,
    });
    this.state.marketplace = this.state.marketplace.map((m) =>
      m.id === extensionId ? { ...m, installed: true } : m
    );
    this.recordAudit(this.getActorName(), 'marketplace:installed', ext.id, 'allowed', `Installed ${ext.name}`);
    this.schedulePersist();
    this.notifySubscribers();
    return { ok: true };
  }

  /* ── Internals ────────────────────────────────────────────────────────── */
  private pushExecution(record: ExecutionRecord): void {
    const retention = this.getSettings().auditRetentionLimit || 500;
    const storageMax = Math.max(10, Math.min(500, this.getModuleConfigNumber('agent-storage', 'maxExecutionHistory', 100)));
    this.state.executions = [record, ...this.state.executions].slice(0, Math.min(storageMax, retention));
    this.recordAudit(
      this.getActorName(),
      `execution:${record.state}`,
      `${record.targetType}:${record.targetId}`,
      record.state === 'completed' ? 'allowed' : record.state === 'cancelled' ? 'blocked' : 'error',
      `${record.targetName} (${record.durationMs}ms)`
    );
    this.events.emit(`execution:${record.state}`, 'agent-runtime', {
      executionId: record.id,
      targetId: record.targetId,
      state: record.state,
    });
    this.schedulePersist();
    this.notifySubscribers();
  }

  private recordAudit(
    actor: string,
    action: string,
    target: string,
    outcome: AuditEvent['outcome'],
    detail: string
  ): void {
    const limit = this.getSettings().auditRetentionLimit || 500;
    this.state.auditEvents = [
      {
        id: makeId('aud'),
        timestamp: new Date().toISOString(),
        actor,
        action,
        target,
        outcome,
        detail,
      },
      ...this.state.auditEvents,
    ].slice(0, limit);
  }

  private getActorName(): string {
    try {
      const user = this.api.auth.getCurrentUser();
      return user?.name || user?.email || 'admin';
    } catch {
      return 'admin';
    }
  }

  private getToolDeps(): NativeToolRuntimeDeps {
    return {
      searchCmsContent: async (query: string) => {
        const types = this.api.content.listContentTypes();
        const q = query.toLowerCase();
        const out: Array<{ id: string; title: string; typeId: string; status: string; slug: string }> = [];
        for (const t of types) {
          const entries = await this.api.content.query(t.id);
          for (const e of entries) {
            if (!q || e.title.toLowerCase().includes(q) || e.slug.toLowerCase().includes(q)) {
              out.push({ id: e.id, title: e.title, typeId: e.typeId, status: e.status, slug: e.slug });
            }
          }
        }
        return out;
      },
      getCmsStats: async () => {
        const types = this.api.content.listContentTypes();
        const byType: Record<string, number> = {};
        let totalEntries = 0;
        for (const t of types) {
          const count = await this.api.content.count(t.id);
          byType[t.id] = count;
          totalEntries += count;
        }
        return { contentTypes: types.length, totalEntries, byType };
      },
      getKnowledgeBases: () => this.state.knowledgeBases,
    };
  }

  private notifySubscribers(): void {
    this.snapshotCache = null;
    for (const listener of this.subscribers) {
      try {
        listener();
      } catch {
        // isolate subscriber errors
      }
    }
  }

  private schedulePersist(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      void this.persistNow();
    }, 120);
  }

  private async persistNow(): Promise<void> {
    try {
      await this.api.storage.set(STORAGE_KEY, this.state);
    } catch (err) {
      this.api.logger.warn(
        'Failed to persist AI Platform state.',
        err instanceof Error ? err.message : String(err)
      );
    }
  }
}
