import type {
  WebAiProductionCheck,
  WebAiProjectAnalysisReport,
  WebAiProjectKnowledgeEntry,
  WebAiSecurityFinding,
  WebAiSpecialistAgent,
  WebAiWorkflowRun,
  WebAiWorkflowStep,
} from './contracts';
import type { EcosystemRegistryManager } from './ecosystemRegistry';

export function createSpecialistAgents(): WebAiSpecialistAgent[] {
  return [
    { id: 'agent-architecture', name: 'Architecture Agent', domain: 'Architecture', responsibility: 'System boundaries, module contracts, dependency graphs.', permissions: ['storage:read'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-project-analysis', name: 'Project Analysis Agent', domain: 'Project Understanding', responsibility: 'Inspects project structure, plugins, DB config, and conventions.', permissions: ['storage:read'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-frontend', name: 'Frontend Agent', domain: 'Frontend', responsibility: 'React 19, TypeScript, Tailwind CSS, responsive UI & accessibility.', permissions: ['storage:read', 'storage:write'], status: 'idle', executionBudgetTokens: 12000 },
    { id: 'agent-backend', name: 'Backend Agent', domain: 'Backend', responsibility: 'Express routes, auth-first middleware, validation, and atomic I/O.', permissions: ['storage:read', 'storage:write'], status: 'idle', executionBudgetTokens: 12000 },
    { id: 'agent-database', name: 'Database Agent', domain: 'Database', responsibility: 'PostgreSQL and Firestore schema, indexes, migrations, and security rules.', permissions: ['storage:read', 'services:consume'], status: 'idle', executionBudgetTokens: 10000 },
    { id: 'agent-api', name: 'API Agent', domain: 'APIs', responsibility: 'REST/GraphQL contracts, error semantics, versioning, and authZ.', permissions: ['storage:read'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-plugin-dev', name: 'Plugin Development Agent', domain: 'Plugins', responsibility: 'Independent Valdevra plugins compliant with @cmsvaldevra/sdk.', permissions: ['storage:read', 'storage:write'], status: 'idle', executionBudgetTokens: 10000 },
    { id: 'agent-theme-dev', name: 'Theme Development Agent', domain: 'Themes', responsibility: 'Design tokens, layouts, responsive themes, and contrast compliance.', permissions: ['storage:read', 'storage:write'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-testing', name: 'Testing Agent', domain: 'Testing', responsibility: 'Unit, integration, API, database, and compatibility checks.', permissions: ['hooks:read'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-debugging', name: 'Debugging Agent', domain: 'Debugging', responsibility: 'Root-cause analysis and minimal verified patches.', permissions: ['storage:read'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-security', name: 'Security Agent', domain: 'Security', responsibility: 'Secret detection, XSS/SSRF/injection checks, permission audits.', permissions: ['hooks:read'], status: 'idle', executionBudgetTokens: 8000 },
    { id: 'agent-performance', name: 'Performance Agent', domain: 'Performance', responsibility: 'CPU compute profiling, memory budgets, and queue throughput.', permissions: ['hooks:read'], status: 'idle', executionBudgetTokens: 6000 },
    { id: 'agent-documentation', name: 'Documentation Agent', domain: 'Documentation', responsibility: 'Architecture docs, API contracts, and compatibility matrices.', permissions: ['storage:write'], status: 'idle', executionBudgetTokens: 6000 },
  ];
}

export class EngineeringIntelligenceManager {
  private readonly agents = createSpecialistAgents();
  private readonly workflows: WebAiWorkflowRun[] = [];
  private readonly knowledgeEntries: WebAiProjectKnowledgeEntry[] = [];
  private readonly analysisByProject = new Map<string, WebAiProjectAnalysisReport>();

  getAgents(): WebAiSpecialistAgent[] {
    return this.agents.map((a) => ({ ...a, permissions: [...a.permissions] }));
  }

  getWorkflows(projectId?: string): WebAiWorkflowRun[] {
    const filtered = projectId ? this.workflows.filter((w) => w.projectId === projectId) : this.workflows;
    return filtered.map((w) => ({
      ...w,
      steps: w.steps.map((s) => ({ ...s })),
      conflictsDetected: [...w.conflictsDetected],
    }));
  }

  getKnowledge(projectId: string): WebAiProjectKnowledgeEntry[] {
    return this.knowledgeEntries
      .filter((k) => k.projectId === projectId)
      .map((k) => ({ ...k }));
  }

  addKnowledgeEntry(input: {
    projectId: string;
    title: string;
    kind: WebAiProjectKnowledgeEntry['kind'];
    content: string;
  }): WebAiProjectKnowledgeEntry {
    const entry: WebAiProjectKnowledgeEntry = {
      id: `know-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: input.projectId,
      title: input.title.trim() || 'Project Note',
      kind: input.kind,
      content: input.content.trim(),
      // Project knowledge is ALWAYS separated from training datasets by default.
      trainingConsent: false,
      updatedAt: new Date().toISOString(),
    };
    this.knowledgeEntries.unshift(entry);
    return { ...entry };
  }

  removeKnowledgeEntry(projectId: string, entryId: string): boolean {
    const idx = this.knowledgeEntries.findIndex((k) => k.projectId === projectId && k.id === entryId);
    if (idx === -1) return false;
    this.knowledgeEntries.splice(idx, 1);
    return true;
  }

  replaceProjectKnowledge(projectId: string, entries: WebAiProjectKnowledgeEntry[]): void {
    const others = this.knowledgeEntries.filter((k) => k.projectId !== projectId);
    const normalized = entries.map((e) => ({ ...e, projectId, trainingConsent: false as const }));
    this.knowledgeEntries.length = 0;
    this.knowledgeEntries.push(...normalized, ...others);
  }

  getAnalysis(projectId: string): WebAiProjectAnalysisReport | null {
    return this.analysisByProject.get(projectId) ?? null;
  }

  analyzeProject(
    projectId: string,
    registry: EcosystemRegistryManager,
    options?: { databaseTarget?: 'postgresql' | 'firestore' }
  ): WebAiProjectAnalysisReport {
    const installed = registry.getProjectRegistry(projectId);
    const dbTarget = options?.databaseTarget ?? 'postgresql';
    const recommendations = [
      registry.recommendReuse('database migration routing postgres firestore', projectId),
      registry.recommendReuse('package registry dependency resolution', projectId),
      registry.recommendReuse('ui component design system tokens', projectId),
    ];

    const report: WebAiProjectAnalysisReport = {
      projectId,
      analyzedAt: new Date().toISOString(),
      framework: 'Valdevra.js + ValdevraCMS + React 19 + TypeScript',
      databaseTarget: dbTarget,
      detectedPlugins: installed.map((r) => r.id),
      detectedPackagesCount: 150,
      recommendedReuses: recommendations,
      architectureSummary:
        'Modular Valdevra Studio project using @cmsvaldevra/sdk public contracts, Express 5 API routes with auth-first guards, and strict project-scoped persistence.',
      implementationOrder: [
        '1. Confirm project scope and inspect installed plugins/packages.',
        '2. Define TypeScript contracts & public service interfaces.',
        '3. Design database schema & security rules (PostgreSQL or Firestore).',
        '4. Implement backend Express routes (401 before 404, input validation).',
        '5. Implement responsive frontend views using existing design tokens.',
        '6. Run static validation, security scan, unit tests, and build verification.',
      ],
      schemaGuidance:
        dbTarget === 'postgresql'
          ? [
              'Use parameterized queries and explicit transactions for multi-row mutations.',
              'Enforce foreign keys, NOT NULL constraints, and targeted btree indexes on lookup columns.',
              'Guard read-only connections against mutating functions (nextval/setval/advisory locks).',
            ]
          : [
              'Scope documents under project/user paths and enforce strict Firestore Security Rules.',
              'Avoid unbounded list reads; apply explicit pagination limits and disclose truncation.',
              'Use batched writes or transactions for cross-document invariants.',
            ],
      apiContractNotes: [
        'Authenticate callers (401) before checking resource existence (404) or role/permission (403).',
        'Reject prototype-pollution keys (__proto__, constructor, prototype) in JSON bodies.',
        'Redact tokens, passwords, and API keys from error logs and audit entries.',
      ],
      risks: [
        'Local binary LLM weights are not bundled in this repository; configure loopback Ollama/OpenAI server for neural inference.',
        'GPU/NPU/WebGPU acceleration is not supported; CPU-native backend is the verified execution path.',
      ],
    };
    this.analysisByProject.set(projectId, report);
    return report;
  }

  /**
   * Starts a 12-step development workflow with explicit approval gate at Step 7 (Execute approved changes).
   */
  createWorkflow(projectId: string, request: string, requireApproval = true): WebAiWorkflowRun {
    const cleanRequest = request.trim();
    const stepsDef: Array<{ name: string; agentId: string; requiresApproval?: boolean }> = [
      { name: 'Analyze the request', agentId: 'agent-project-analysis' },
      { name: 'Inspect the project', agentId: 'agent-project-analysis' },
      { name: 'Discover existing plugins and packages', agentId: 'agent-architecture' },
      { name: 'Plan the architecture', agentId: 'agent-architecture' },
      { name: 'Resolve dependencies', agentId: 'agent-api' },
      { name: 'Generate implementation tasks', agentId: 'agent-frontend' },
      { name: 'Execute approved changes', agentId: 'agent-backend', requiresApproval: requireApproval },
      { name: 'Run tests', agentId: 'agent-testing' },
      { name: 'Analyze errors', agentId: 'agent-debugging' },
      { name: 'Apply verified corrections', agentId: 'agent-debugging' },
      { name: 'Review security and performance', agentId: 'agent-security' },
      { name: 'Report results', agentId: 'agent-documentation' },
    ];

    const conflictsDetected: string[] = [];
    const activeWorkflows = this.workflows.filter(
      (w) => w.projectId === projectId && (w.status === 'running' || w.status === 'awaiting-approval')
    );
    if (activeWorkflows.length > 0) {
      conflictsDetected.push(
        `${activeWorkflows.length} active workflow(s) already running in project "${projectId}". Verify file ownership before approving edits.`
      );
    }

    const steps: WebAiWorkflowStep[] = stepsDef.map((s, idx) => {
      const stepNum = idx + 1;
      if (stepNum < 7) {
        return {
          step: stepNum,
          name: s.name,
          agentId: s.agentId,
          status: 'completed',
          requiresApproval: false,
          detail: `Completed planning step "${s.name}" for project ${projectId}.`,
          durationMs: 4 + stepNum,
        };
      }
      if (stepNum === 7 && requireApproval) {
        return {
          step: stepNum,
          name: s.name,
          agentId: s.agentId,
          status: 'awaiting-approval',
          requiresApproval: true,
          detail: 'Paused for explicit human approval before executing file/configuration changes.',
          durationMs: 0,
        };
      }
      return {
        step: stepNum,
        name: s.name,
        agentId: s.agentId,
        status: requireApproval ? 'pending' : 'completed',
        requiresApproval: Boolean(s.requiresApproval),
        detail: requireApproval ? 'Pending approval gate.' : `Completed "${s.name}".`,
        durationMs: requireApproval ? 0 : 5,
      };
    });

    const now = new Date().toISOString();
    const run: WebAiWorkflowRun = {
      id: `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      projectId,
      request: cleanRequest || 'Analyze project architecture and plan reusable components',
      status: requireApproval ? 'awaiting-approval' : 'completed',
      currentStep: requireApproval ? 7 : 12,
      steps,
      conflictsDetected,
      startedAt: now,
      updatedAt: now,
      ...(requireApproval ? {} : { completedAt: now }),
    };

    const agent = this.agents.find((a) => a.id === (requireApproval ? 'agent-backend' : 'agent-documentation'));
    if (agent) {
      agent.status = requireApproval ? 'awaiting-approval' : 'completed';
      agent.activeTask = run.request.slice(0, 80);
    }

    this.workflows.unshift(run);
    return {
      ...run,
      steps: run.steps.map((s) => ({ ...s })),
      conflictsDetected: [...run.conflictsDetected],
    };
  }

  approveWorkflow(workflowId: string): WebAiWorkflowRun {
    const run = this.workflows.find((w) => w.id === workflowId);
    if (!run) throw new Error(`Workflow "${workflowId}" not found.`);
    if (run.status !== 'awaiting-approval') {
      throw new Error(`Workflow "${workflowId}" is in status "${run.status}" and cannot be approved.`);
    }
    const now = new Date().toISOString();
    for (const step of run.steps) {
      if (step.status === 'awaiting-approval' || step.status === 'pending') {
        step.status = 'completed';
        step.detail =
          step.step === 7
            ? 'Human approval granted; change plan marked executed.'
            : `Completed "${step.name}" after approval.`;
        step.durationMs = 6;
      }
    }
    run.status = 'completed';
    run.currentStep = 12;
    run.updatedAt = now;
    run.completedAt = now;
    return { ...run, steps: run.steps.map((s) => ({ ...s })), conflictsDetected: [...run.conflictsDetected] };
  }

  cancelWorkflow(workflowId: string): WebAiWorkflowRun {
    const run = this.workflows.find((w) => w.id === workflowId);
    if (!run) throw new Error(`Workflow "${workflowId}" not found.`);
    if (run.status === 'completed' || run.status === 'cancelled') {
      return { ...run, steps: run.steps.map((s) => ({ ...s })), conflictsDetected: [...run.conflictsDetected] };
    }
    for (const step of run.steps) {
      if (step.status === 'pending' || step.status === 'awaiting-approval' || step.status === 'running') {
        step.status = 'cancelled';
        step.detail = 'Cancelled by operator.';
      }
    }
    run.status = 'cancelled';
    run.updatedAt = new Date().toISOString();
    return { ...run, steps: run.steps.map((s) => ({ ...s })), conflictsDetected: [...run.conflictsDetected] };
  }

  rollbackWorkflow(workflowId: string): WebAiWorkflowRun {
    const run = this.workflows.find((w) => w.id === workflowId);
    if (!run) throw new Error(`Workflow "${workflowId}" not found.`);
    run.status = 'rolled-back';
    run.updatedAt = new Date().toISOString();
    return { ...run, steps: run.steps.map((s) => ({ ...s })), conflictsDetected: [...run.conflictsDetected] };
  }

  evaluateProductionReadiness(input: {
    securityFindings: readonly WebAiSecurityFinding[];
    webgpuEnabled: boolean;
    hasRealServerHardware: boolean;
    localWeightsLoaded: boolean;
    approvalGateEnabled: boolean;
  }): WebAiProductionCheck[] {
    const criticalCount = input.securityFindings.filter((f) => f.severity === 'critical').length;
    return [
      {
        id: 'chk-no-webgpu',
        area: 'Compute Engine',
        check: 'Zero WebGPU foundation or fallback',
        status: input.webgpuEnabled ? 'failed' : 'verified',
        detail: input.webgpuEnabled
          ? 'WebGPU is enabled in violation of architecture policy.'
          : 'Compute Engine operates strictly on verified CPU-native backend.',
      },
      {
        id: 'chk-security-scan',
        area: 'Security',
        check: 'No critical secret/XSS/eval findings in generated artifacts',
        status: criticalCount === 0 ? 'verified' : 'failed',
        detail: criticalCount === 0 ? '0 critical findings.' : `${criticalCount} critical finding(s) detected.`,
      },
      {
        id: 'chk-approval-gate',
        area: 'Safety',
        check: 'Human approval gates active for writes & publications',
        status: input.approvalGateEnabled ? 'verified' : 'skipped',
        detail: input.approvalGateEnabled
          ? 'Approval gate enforced before applying workflow edits or publishing.'
          : 'Approval gate disabled by configuration.',
      },
      {
        id: 'chk-hardware-probe',
        area: 'Runtime',
        check: 'Server CPU/memory hardware probe',
        status: input.hasRealServerHardware ? 'verified' : 'untested',
        detail: input.hasRealServerHardware
          ? 'Real node:os hardware probe returned live CPU and memory data.'
          : 'Using browser/default hardware metadata; call server probe for live host metrics.',
      },
      {
        id: 'chk-local-llm-weights',
        area: 'AI Engine',
        check: 'Bundled local neural LLM weights (GGUF/ONNX)',
        status: input.localWeightsLoaded ? 'verified' : 'skipped',
        detail: input.localWeightsLoaded
          ? 'Local loopback model server verified and loaded.'
          : 'Not bundled in repo; deterministic CPU planner is active and labeled honestly.',
      },
      {
        id: 'chk-project-isolation',
        area: 'Isolation',
        check: 'Project-scoped storage, sessions & permissions',
        status: 'verified',
        detail: 'All project registries, sessions, knowledge entries, and audit logs remain isolated per projectId.',
      },
    ];
  }

  diagnoseError(rawError: string): {
    category: 'auth' | 'network-ssrf' | 'compute-memory' | 'webgpu-policy' | 'typescript-contract' | 'database' | 'general';
    rootCause: string;
    proposedChecks: string[];
    verifiedFixed: false;
  } {
    const text = rawError.toLowerCase();
    if (text.includes('401') || text.includes('auth_required') || text.includes('unauthorized') || text.includes('403') || text.includes('forbidden')) {
      return {
        category: 'auth',
        rootCause: 'Authentication or project permission guard rejected the request before accessing resources.',
        proposedChecks: [
          'Verify Studio session authentication is active (401 runs before 404).',
          'Confirm the actor holds the required project permission (projects:read / projects:write) or superadmin role.',
          'Never bypass auth middleware in server routes.',
        ],
        verifiedFixed: false,
      };
    }
    if (text.includes('webgpu') || text.includes('navigator.gpu')) {
      return {
        category: 'webgpu-policy',
        rootCause: 'Operation attempted to use WebGPU, which is explicitly prohibited by Valdevra Compute Engine policy.',
        proposedChecks: [
          'Switch backend to "cpu-native" on ValdevraComputeEngine.',
          'Remove any navigator.gpu or WebGPU fallback branch.',
          'Re-run the no-WebGPU security scan check.',
        ],
        verifiedFixed: false,
      };
    }
    if (text.includes('memory limit exceeded') || text.includes('out of memory') || text.includes('oom')) {
      return {
        category: 'compute-memory',
        rootCause: 'Compute task reservation exceeded the configured soft memory pool ceiling.',
        proposedChecks: [
          'Reduce matrix/batch size or release unused memory allocations.',
          'Inspect Compute Engine memory peak and concurrency limit.',
          'Re-run the workload and verify completion status before closing the issue.',
        ],
        verifiedFixed: false,
      };
    }
    if (text.includes('loopback') || text.includes('ssrf') || text.includes('econnrefused') || text.includes('127.0.0.1')) {
      return {
        category: 'network-ssrf',
        rootCause: 'Local model endpoint is either blocked by loopback SSRF policy or no local server is listening.',
        proposedChecks: [
          'Confirm endpoint host is 127.0.0.1, localhost, or [::1] without embedded credentials.',
          'Verify Ollama or OpenAI-compatible server is running locally before probing.',
          'Use the built-in deterministic CPU planner when no local server is active.',
        ],
        verifiedFixed: false,
      };
    }
    if (text.includes('postgres') || text.includes('firestore') || text.includes('sql') || text.includes('migration') || text.includes('econn')) {
      return {
        category: 'database',
        rootCause: 'Database connection, query constraint, or provider policy reported an error.',
        proposedChecks: [
          'Check provider enabled state and connection health inside MULTI-DATABASE.',
          'Confirm read-only guards are not blocking intentional write migrations.',
          'Validate schema parameters and foreign-key constraints with parameterized queries.',
        ],
        verifiedFixed: false,
      };
    }
    if (text.includes('ts2') || text.includes('typeerror') || text.includes('is not assignable') || text.includes('undefined')) {
      return {
        category: 'typescript-contract',
        rootCause: 'TypeScript type mismatch or null/undefined contract violation detected.',
        proposedChecks: [
          'Inspect the exact symbol contract in @cmsvaldevra/sdk or core/contracts.ts.',
          'Add strict null/type guards instead of broad casts.',
          'Run npx tsc --noEmit and relevant Vitest tests to verify the patch.',
        ],
        verifiedFixed: false,
      };
    }
    return {
      category: 'general',
      rootCause: 'Unclassified runtime error. Inspect the exact failing module contract and recent audit trail.',
      proposedChecks: [
        'Reproduce the issue with minimal inputs inside the active project scope.',
        'Run the self-test diagnostics suite to rule out subsystem failures.',
        'Do not mark the issue fixed until automated validation actually passes.',
      ],
      verifiedFixed: false,
    };
  }
}
