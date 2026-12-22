import { AI_PLATFORM_VERSION } from '../manifest';
import type { AiModuleDefinition } from '../core/contracts';

const nowIso = () => new Date().toISOString();

function healthy(moduleId: string, summary: string, details?: Record<string, string | number | boolean>) {
  return {
    moduleId,
    status: 'healthy' as const,
    summary,
    checkedAt: nowIso(),
    details,
  };
}

const RAW_AI_PLATFORM_MODULES: AiModuleDefinition[] = [
  // ── Mandatory Core Modules ───────────────────────────────────────────────
  {
    manifest: {
      id: 'agent-core',
      name: 'Agent Core',
      description: 'Agent identity, definitions, contracts, versioning, templates, and validation.',
      icon: 'Cpu',
      version: AI_PLATFORM_VERSION,
      category: 'Core',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: [],
      permissions: ['ai:agents:read', 'ai:agents:write'],
      mandatory: true,
      configSchema: [
        {
          key: 'strictSchemaValidation',
          label: 'Strict Schema Validation',
          type: 'boolean',
          description: 'Validate agent definitions and input/output JSON contracts before saving.',
          defaultValue: true,
        },
      ],
      defaultConfig: { strictSchemaValidation: true },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:agent-core', { version: AI_PLATFORM_VERSION, active: true });
    },
    healthCheck: () => healthy('agent-core', 'Agent definition contracts and validation active.'),
  },
  {
    manifest: {
      id: 'agent-runtime',
      name: 'Agent Runtime',
      description: 'Stateful execution engine with transition guards, timeouts, retries, and cancellation.',
      icon: 'Play',
      version: AI_PLATFORM_VERSION,
      category: 'Core',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-storage', 'agent-security'],
      permissions: ['ai:runtime:execute', 'ai:runtime:control'],
      mandatory: true,
      configSchema: [
        {
          key: 'defaultTimeoutMs',
          label: 'Default Timeout (ms)',
          type: 'number',
          description: 'Maximum duration per agent or workflow step execution.',
          defaultValue: 30000,
        },
        {
          key: 'maxSteps',
          label: 'Max Execution Steps',
          type: 'number',
          description: 'Hard upper bound to prevent runaway execution loops.',
          defaultValue: 16,
        },
      ],
      defaultConfig: { defaultTimeoutMs: 30000, maxSteps: 16 },
      navSection: { group: 'Operations', viewId: 'executions', label: 'Executions', order: 20 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:agent-runtime', { engine: 'native-state-machine', active: true });
    },
    healthCheck: () => healthy('agent-runtime', 'Native state-machine runtime ready for execution.'),
  },
  {
    manifest: {
      id: 'agent-storage',
      name: 'Agent Storage',
      description: 'Durable plugin-scoped persistence for agents, executions, memory, artifacts, and module states.',
      icon: 'Database',
      version: AI_PLATFORM_VERSION,
      category: 'Core',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: [],
      permissions: ['storage:read', 'storage:write'],
      mandatory: true,
      configSchema: [
        {
          key: 'maxExecutionHistory',
          label: 'Max Retained Executions',
          type: 'number',
          description: 'Number of recent execution records kept in durable storage.',
          defaultValue: 100,
        },
      ],
      defaultConfig: { maxExecutionHistory: 100 },
      navSection: { group: 'Administration', viewId: 'storage', label: 'Core & Storage', order: 5 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:agent-storage', { backend: 'valdevra-plugin-storage', active: true });
    },
    healthCheck: () => healthy('agent-storage', 'Scoped CMS plugin storage adapter connected.'),
  },
  {
    manifest: {
      id: 'agent-security',
      name: 'Agent Security',
      description: 'Permission boundaries, approval gates, secret-ref enforcement, audit trail, and emergency stop.',
      icon: 'ShieldCheck',
      version: AI_PLATFORM_VERSION,
      category: 'Governance',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-storage'],
      permissions: ['ai:security:manage', 'ai:audit:read'],
      mandatory: true,
      configSchema: [
        {
          key: 'blockPlaintextSecrets',
          label: 'Block Plaintext API Keys',
          type: 'boolean',
          description: 'Refuse raw secret keys in client-side provider configs; require server env references.',
          defaultValue: true,
        },
        {
          key: 'requireApprovals',
          label: 'Require Approval Gates',
          type: 'boolean',
          description: 'Hold external or high-impact tool actions until approved by an operator.',
          defaultValue: true,
        },
      ],
      defaultConfig: { blockPlaintextSecrets: true, requireApprovals: true },
      navSection: { group: 'Administration', viewId: 'security', label: 'Security', order: 10 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:agent-security', { guardMode: 'strict', active: true });
    },
    healthCheck: () => healthy('agent-security', 'Security guardrails and audit trail active.'),
  },

  // ── Development & Orchestration ──────────────────────────────────────────
  {
    manifest: {
      id: 'agent-studio',
      name: 'Agent Studio',
      description: 'Visual and code-first agent builder with live interactive playground.',
      icon: 'Sparkles',
      version: AI_PLATFORM_VERSION,
      category: 'Development',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-runtime'],
      permissions: ['ai:agents:write', 'ai:runtime:execute'],
      configSchema: [
        {
          key: 'enableCodeEditor',
          label: 'Enable Code-First Editor',
          type: 'boolean',
          description: 'Show JSON/TypeScript definition editor alongside visual controls.',
          defaultValue: true,
        },
      ],
      defaultConfig: { enableCodeEditor: true },
      navSection: { group: 'Development', viewId: 'agent-studio', label: 'Agent Studio', order: 20 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:agent-studio', { ready: true });
    },
    healthCheck: () => healthy('agent-studio', 'Visual builder, code editor, and playground ready.'),
  },
  {
    manifest: {
      id: 'agent-manager',
      name: 'Agent Manager',
      description: 'Catalog, search, versioning, cloning, publishing, and archiving for all agents.',
      icon: 'Bot',
      version: AI_PLATFORM_VERSION,
      category: 'Development',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-storage'],
      permissions: ['ai:agents:read', 'ai:agents:write'],
      configSchema: [
        {
          key: 'defaultAgentStatus',
          label: 'Default Agent Status',
          type: 'select',
          options: ['draft', 'published'],
          description: 'Initial lifecycle status assigned to newly created agents.',
          defaultValue: 'draft',
        },
        {
          key: 'showArchivedByDefault',
          label: 'Show Archived Agents',
          type: 'boolean',
          description: 'Include archived agents in the Agent Manager catalog by default.',
          defaultValue: false,
        },
      ],
      defaultConfig: { defaultAgentStatus: 'draft', showArchivedByDefault: false },
      navSection: { group: 'Development', viewId: 'agent-manager', label: 'Agent Manager', order: 30 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:agent-manager', { ready: true });
    },
    healthCheck: () => healthy('agent-manager', 'Agent catalog and lifecycle controls ready.'),
  },
  {
    manifest: {
      id: 'multi-agent',
      name: 'Multi-Agent Orchestrator',
      description: 'Sequential, parallel, and supervisor agent teams with delegation depth & loop guards.',
      icon: 'Users',
      version: AI_PLATFORM_VERSION,
      category: 'Orchestration',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-runtime'],
      permissions: ['ai:teams:manage', 'ai:runtime:execute'],
      configSchema: [
        {
          key: 'maxDelegationDepth',
          label: 'Max Delegation Depth',
          type: 'number',
          description: 'Prevents unbounded recursive agent-to-agent delegation.',
          defaultValue: 4,
        },
      ],
      defaultConfig: { maxDelegationDepth: 4 },
      navSection: { group: 'Development', viewId: 'agent-teams', label: 'Agent Teams', order: 40 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:multi-agent', { strategies: ['sequential', 'parallel', 'supervisor'] });
    },
    healthCheck: () => healthy('multi-agent', 'Multi-agent delegation engine ready.'),
  },
  {
    manifest: {
      id: 'workflow-studio',
      name: 'Workflow Studio',
      description: 'Decoupled DAG workflow engine with visual node graph editor and step-by-step runner.',
      icon: 'GitBranch',
      version: AI_PLATFORM_VERSION,
      category: 'Orchestration',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-runtime', 'tool-hub'],
      permissions: ['ai:workflows:manage', 'ai:runtime:execute'],
      configSchema: [
        {
          key: 'maxNodesPerRun',
          label: 'Max Nodes Per Run',
          type: 'number',
          description: 'Safety cap on nodes evaluated in a single workflow execution.',
          defaultValue: 50,
        },
      ],
      defaultConfig: { maxNodesPerRun: 50 },
      navSection: { group: 'Development', viewId: 'workflow-studio', label: 'Workflow Studio', order: 50 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:workflow-studio', { ready: true });
    },
    healthCheck: () => healthy('workflow-studio', 'DAG workflow engine and visual canvas ready.'),
  },
  {
    manifest: {
      id: 'planning',
      name: 'Planning Engine',
      description: 'Goal decomposition, dependency-validated task plans, replanning, and decision logs.',
      icon: 'ListChecks',
      version: AI_PLATFORM_VERSION,
      category: 'Orchestration',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core'],
      permissions: ['ai:planning:manage'],
      configSchema: [
        {
          key: 'defaultTaskLimit',
          label: 'Max Tasks Per Plan',
          type: 'number',
          description: 'Recommended upper bound for tasks generated in a single plan.',
          defaultValue: 25,
        },
        {
          key: 'autoLogDecisions',
          label: 'Auto-Log Decisions',
          type: 'boolean',
          description: 'Record task status transitions and replans in the plan decision log.',
          defaultValue: true,
        },
      ],
      defaultConfig: { defaultTaskLimit: 25, autoLogDecisions: true },
      navSection: { group: 'Development', viewId: 'planning', label: 'Planning', order: 55 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:planning', { ready: true });
    },
    healthCheck: () => healthy('planning', 'Task decomposition and DAG plan validator ready.'),
  },
  {
    manifest: {
      id: 'developer-workspace',
      name: 'Developer Workspace',
      description: 'Project explorer, virtual TypeScript/JSON editor, and exportable agent bundle builder.',
      icon: 'Code2',
      version: AI_PLATFORM_VERSION,
      category: 'Development',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-storage'],
      permissions: ['ai:projects:manage'],
      configSchema: [
        {
          key: 'defaultFileLanguage',
          label: 'Default File Language',
          type: 'select',
          options: ['typescript', 'json', 'markdown', 'yaml'],
          description: 'Language pre-selected when adding a new file to a project bundle.',
          defaultValue: 'typescript',
        },
        {
          key: 'includeSchemasInExport',
          label: 'Include Schemas in Exports',
          type: 'boolean',
          description: 'Bundle agent input/output JSON contracts inside exported project snapshots.',
          defaultValue: true,
        },
      ],
      defaultConfig: { defaultFileLanguage: 'typescript', includeSchemasInExport: true },
      navSection: { group: 'Development', viewId: 'developer-workspace', label: 'Dev Workspace', order: 60 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:developer-workspace', { ready: true });
    },
    healthCheck: () => healthy('developer-workspace', 'Project file explorer and code workspace ready.'),
  },

  // ── Resources ────────────────────────────────────────────────────────────
  {
    manifest: {
      id: 'model-hub',
      name: 'Model Hub',
      description: 'Provider-neutral adapter registry for OpenAI, Gemini, Anthropic, Ollama, and HTTP endpoints.',
      icon: 'Layers',
      version: AI_PLATFORM_VERSION,
      category: 'Resources',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-security', 'agent-storage'],
      permissions: ['ai:providers:manage'],
      configSchema: [
        {
          key: 'allowLocalOllama',
          label: 'Allow Local Ollama References',
          type: 'boolean',
          description: 'Allow declaring local Ollama endpoints in provider configurations.',
          defaultValue: true,
        },
      ],
      defaultConfig: { allowLocalOllama: true },
      navSection: { group: 'Resources', viewId: 'model-hub', label: 'Model Hub', order: 10 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:model-hub', { mode: 'adapter-registry' });
    },
    healthCheck: () =>
      healthy('model-hub', 'Provider adapter contracts ready. External providers are optional.'),
  },
  {
    manifest: {
      id: 'tool-hub',
      name: 'Tool Hub',
      description: 'Native tool registry with real CMS/utility tools, schema validation, and custom tool specs.',
      icon: 'Wrench',
      version: AI_PLATFORM_VERSION,
      category: 'Resources',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-security', 'agent-storage'],
      permissions: ['ai:tools:manage', 'ai:tools:execute'],
      configSchema: [
        {
          key: 'defaultToolTimeoutMs',
          label: 'Default Tool Timeout (ms)',
          type: 'number',
          description: 'Timeout applied when executing tools.',
          defaultValue: 10000,
        },
      ],
      defaultConfig: { defaultToolTimeoutMs: 10000 },
      navSection: { group: 'Resources', viewId: 'tool-hub', label: 'Tool Hub', order: 20 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:tool-hub', { ready: true });
    },
    healthCheck: () => healthy('tool-hub', 'Built-in native tools and custom tool registry ready.'),
  },
  {
    manifest: {
      id: 'memory',
      name: 'Memory System',
      description: 'Working, session, episodic, semantic, and procedural memory store with search and expiration.',
      icon: 'Brain',
      version: AI_PLATFORM_VERSION,
      category: 'Resources',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-storage'],
      permissions: ['ai:memory:read', 'ai:memory:write'],
      configSchema: [
        {
          key: 'defaultRetentionDays',
          label: 'Default Retention (days)',
          type: 'number',
          description: 'Default TTL suggestion for ephemeral session memory entries.',
          defaultValue: 30,
        },
      ],
      defaultConfig: { defaultRetentionDays: 30 },
      navSection: { group: 'Resources', viewId: 'memory', label: 'Memory', order: 30 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:memory', { ready: true });
    },
    healthCheck: () => healthy('memory', 'Scoped memory store ready.'),
  },
  {
    manifest: {
      id: 'knowledge',
      name: 'Knowledge & RAG',
      description: 'Zero-dependency document ingestion, chunking, local lexical/TF ranking, and citation retrieval.',
      icon: 'BookOpen',
      version: AI_PLATFORM_VERSION,
      category: 'Resources',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-storage'],
      permissions: ['ai:knowledge:read', 'ai:knowledge:write'],
      configSchema: [
        {
          key: 'defaultChunkSize',
          label: 'Default Chunk Size (chars)',
          type: 'number',
          description: 'Character window used when splitting ingested documents.',
          defaultValue: 480,
        },
      ],
      defaultConfig: { defaultChunkSize: 480 },
      navSection: { group: 'Resources', viewId: 'knowledge', label: 'Knowledge', order: 40 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:knowledge', { engine: 'local-tf-cosine' });
    },
    healthCheck: () =>
      healthy('knowledge', 'Local zero-dependency chunking and citation search ready.'),
  },
  {
    manifest: {
      id: 'artifact-manager',
      name: 'Artifact Manager',
      description: 'Manage generated documents, code bundles, reports, JSON outputs, and logs with downloads.',
      icon: 'FileCode2',
      version: AI_PLATFORM_VERSION,
      category: 'Resources',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-storage'],
      permissions: ['ai:artifacts:read', 'ai:artifacts:write'],
      configSchema: [
        {
          key: 'maxArtifacts',
          label: 'Max Stored Artifacts',
          type: 'number',
          description: 'Maximum number of artifact records retained in plugin storage.',
          defaultValue: 200,
        },
        {
          key: 'autoTrackExecutionOutputs',
          label: 'Track Execution Outputs',
          type: 'boolean',
          description: 'Allow saving completed execution outputs directly as downloadable artifacts.',
          defaultValue: true,
        },
      ],
      defaultConfig: { maxArtifacts: 200, autoTrackExecutionOutputs: true },
      navSection: { group: 'Resources', viewId: 'artifacts', label: 'Artifacts', order: 50 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:artifact-manager', { ready: true });
    },
    healthCheck: () => healthy('artifact-manager', 'Artifact registry and download export ready.'),
  },

  // ── Automation ───────────────────────────────────────────────────────────
  {
    manifest: {
      id: 'browser-automation',
      name: 'Browser Automation',
      description: 'Browser session policies and capability adapter (requires external headless browser runner).',
      icon: 'Globe',
      version: AI_PLATFORM_VERSION,
      category: 'Automation',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-security'],
      permissions: ['ai:automation:browser'],
      configSchema: [
        {
          key: 'requireOriginAllowlist',
          label: 'Require Origin Allowlist',
          type: 'boolean',
          description: 'Restrict automated browser sessions to explicitly approved domains.',
          defaultValue: true,
        },
        {
          key: 'originAllowlist',
          label: 'Allowed Origins (comma-separated)',
          type: 'string',
          description: 'Domains permitted when an external headless browser worker is attached.',
          defaultValue: 'localhost,127.0.0.1',
        },
        {
          key: 'maxSessionMinutes',
          label: 'Max Session Duration (minutes)',
          type: 'number',
          description: 'Hard timeout for remote browser sessions.',
          defaultValue: 10,
        },
      ],
      defaultConfig: {
        requireOriginAllowlist: true,
        originAllowlist: 'localhost,127.0.0.1',
        maxSessionMinutes: 10,
      },
      navSection: { group: 'Operations', viewId: 'browser-automation', label: 'Browser Adapter', order: 15 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:browser-automation', { runtimeAttached: false });
    },
    healthCheck: () => ({
      moduleId: 'browser-automation',
      status: 'degraded',
      summary:
        'Policy layer ready. External headless browser runtime (Playwright/CDP worker) is not attached in this browser environment.',
      checkedAt: nowIso(),
      details: { runtimeAttached: false },
    }),
  },
  {
    manifest: {
      id: 'computer-automation',
      name: 'Computer Automation',
      description: 'Optional isolated desktop interaction adapter requiring OS-level runner and user approval.',
      icon: 'Monitor',
      version: AI_PLATFORM_VERSION,
      category: 'Automation',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-security'],
      permissions: ['ai:automation:desktop'],
      configSchema: [
        {
          key: 'alwaysRequireApproval',
          label: 'Always Require Approval',
          type: 'boolean',
          description: 'Require explicit operator confirmation before every desktop action.',
          defaultValue: true,
        },
        {
          key: 'allowedActions',
          label: 'Allowed Action Kinds',
          type: 'string',
          description: 'Comma-separated allowlist of actions permitted by policy.',
          defaultValue: 'screenshot,read-text,focus-window',
        },
      ],
      defaultConfig: {
        alwaysRequireApproval: true,
        allowedActions: 'screenshot,read-text,focus-window',
      },
      navSection: { group: 'Operations', viewId: 'computer-automation', label: 'Desktop Adapter', order: 16 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:computer-automation', { runtimeAttached: false });
    },
    healthCheck: () => ({
      moduleId: 'computer-automation',
      status: 'degraded',
      summary:
        'Approval contract ready. Isolated OS desktop automation worker is not attached in this environment.',
      checkedAt: nowIso(),
      details: { runtimeAttached: false },
    }),
  },
  {
    manifest: {
      id: 'automation',
      name: 'Automation Center',
      description: 'Triggers, schedules, webhooks, and CMS event rules dispatching agents or workflows.',
      icon: 'Zap',
      version: AI_PLATFORM_VERSION,
      category: 'Automation',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-runtime', 'workflow-studio'],
      permissions: ['ai:automations:manage'],
      configSchema: [
        {
          key: 'maxTriggers',
          label: 'Max Automation Triggers',
          type: 'number',
          description: 'Upper bound on active automation rules inside this workspace.',
          defaultValue: 50,
        },
        {
          key: 'requireManualConfirmationForWebhooks',
          label: 'Confirm Webhook Dispatches',
          type: 'boolean',
          description: 'Require explicit operator review before activating webhook-driven triggers.',
          defaultValue: true,
        },
      ],
      defaultConfig: { maxTriggers: 50, requireManualConfirmationForWebhooks: true },
      navSection: { group: 'Operations', viewId: 'automations', label: 'Automations', order: 10 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:automation', { ready: true });
    },
    healthCheck: () => healthy('automation', 'Automation triggers and manual dispatch ready.'),
  },

  // ── Operations ───────────────────────────────────────────────────────────
  {
    manifest: {
      id: 'evaluation',
      name: 'Evaluation Lab',
      description: 'Deterministic test suites verifying real agent and tool outputs against assertions.',
      icon: 'FlaskConical',
      version: AI_PLATFORM_VERSION,
      category: 'Operations',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-runtime', 'tool-hub'],
      permissions: ['ai:evaluations:run'],
      configSchema: [
        {
          key: 'defaultPassThresholdPercent',
          label: 'Pass Threshold (%)',
          type: 'number',
          description: 'Minimum score percentage considered passing for evaluation suites.',
          defaultValue: 80,
        },
        {
          key: 'stopOnFirstFailure',
          label: 'Stop on First Failure',
          type: 'boolean',
          description: 'Halt suite execution immediately after the first failed test case.',
          defaultValue: false,
        },
      ],
      defaultConfig: { defaultPassThresholdPercent: 80, stopOnFirstFailure: false },
      navSection: { group: 'Operations', viewId: 'evaluations', label: 'Evaluations', order: 30 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:evaluation', { ready: true });
    },
    healthCheck: () => healthy('evaluation', 'Deterministic evaluation runner ready.'),
  },
  {
    manifest: {
      id: 'observability',
      name: 'Observability Center',
      description: 'Live traces, execution telemetry, latency, success rates, and audit events from real runs.',
      icon: 'Activity',
      version: AI_PLATFORM_VERSION,
      category: 'Operations',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-runtime', 'agent-security'],
      permissions: ['ai:observability:read'],
      configSchema: [
        {
          key: 'traceSampleRatePercent',
          label: 'Trace Sample Rate (%)',
          type: 'number',
          description: 'Percentage of completed runs captured in detailed observability summaries.',
          defaultValue: 100,
        },
        {
          key: 'captureStepSummaries',
          label: 'Capture Step Summaries',
          type: 'boolean',
          description: 'Store per-step input/output summaries inside execution trace records.',
          defaultValue: true,
        },
      ],
      defaultConfig: { traceSampleRatePercent: 100, captureStepSummaries: true },
      navSection: { group: 'Operations', viewId: 'observability', label: 'Observability', order: 40 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:observability', { ready: true });
    },
    healthCheck: () => healthy('observability', 'Real-time execution telemetry collector active.'),
  },
  {
    manifest: {
      id: 'deployment',
      name: 'Deployment Center',
      description: 'Exportable deployment specs for CMS-hosted, Node.js, Docker, Kubernetes, and serverless targets.',
      icon: 'Rocket',
      version: AI_PLATFORM_VERSION,
      category: 'Operations',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-security'],
      permissions: ['ai:deployments:manage'],
      configSchema: [
        {
          key: 'defaultTargetEnvironment',
          label: 'Default Target Environment',
          type: 'select',
          options: ['cms-hosted', 'nodejs', 'docker', 'kubernetes', 'serverless'],
          description: 'Environment pre-selected when creating a new deployment manifest.',
          defaultValue: 'docker',
        },
        {
          key: 'includeHealthcheck',
          label: 'Include Healthcheck Probes',
          type: 'boolean',
          description: 'Emit container/runtime healthcheck directives in exported manifests.',
          defaultValue: true,
        },
      ],
      defaultConfig: { defaultTargetEnvironment: 'docker', includeHealthcheck: true },
      navSection: { group: 'Operations', viewId: 'deployments', label: 'Deployments', order: 50 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:deployment', { ready: true });
    },
    healthCheck: () => healthy('deployment', 'Deployment configuration and manifest exporter ready.'),
  },

  // ── Ecosystem ────────────────────────────────────────────────────────────
  {
    manifest: {
      id: 'mcp',
      name: 'MCP Integration',
      description: 'Model Context Protocol server registry, transport configuration, and tool declaration specs.',
      icon: 'Plug',
      version: AI_PLATFORM_VERSION,
      category: 'Ecosystem',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['tool-hub', 'agent-security'],
      permissions: ['ai:mcp:manage'],
      configSchema: [
        {
          key: 'defaultTransport',
          label: 'Default MCP Transport',
          type: 'select',
          options: ['streamable-http', 'sse', 'stdio'],
          description: 'Transport pre-selected when registering a new MCP server config.',
          defaultValue: 'streamable-http',
        },
        {
          key: 'requireEnvRefForAuth',
          label: 'Require Env Ref for Auth',
          type: 'boolean',
          description: 'Enforce environment-variable references instead of raw tokens.',
          defaultValue: true,
        },
      ],
      defaultConfig: { defaultTransport: 'streamable-http', requireEnvRefForAuth: true },
      navSection: { group: 'Ecosystem', viewId: 'mcp', label: 'MCP', order: 10 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:mcp', { ready: true });
    },
    healthCheck: () => healthy('mcp', 'MCP configuration registry ready (external servers optional).'),
  },
  {
    manifest: {
      id: 'a2a',
      name: 'A2A Integration',
      description: 'Agent-to-Agent capability card generator and remote peer registry.',
      icon: 'Network',
      version: AI_PLATFORM_VERSION,
      category: 'Ecosystem',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-security'],
      permissions: ['ai:a2a:manage'],
      configSchema: [
        {
          key: 'publishAgentCard',
          label: 'Expose A2A Agent Card',
          type: 'boolean',
          description: 'Generate structured capability metadata for peer discovery exports.',
          defaultValue: true,
        },
        {
          key: 'requireEnvRefForPeers',
          label: 'Require Env Ref for Peers',
          type: 'boolean',
          description: 'Block raw bearer tokens or API keys in peer authentication settings.',
          defaultValue: true,
        },
      ],
      defaultConfig: { publishAgentCard: true, requireEnvRefForPeers: true },
      navSection: { group: 'Ecosystem', viewId: 'a2a', label: 'A2A', order: 20 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:a2a', { ready: true });
    },
    healthCheck: () => healthy('a2a', 'A2A capability descriptor and peer registry ready.'),
  },
  {
    manifest: {
      id: 'package-manager',
      name: 'SDK Package Manager',
      description: 'Track @valdevra/agent-* zero-dependency SDK contracts, versions, and manifest validation.',
      icon: 'Package',
      version: AI_PLATFORM_VERSION,
      category: 'Ecosystem',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core'],
      permissions: ['ai:sdk:read'],
      configSchema: [
        {
          key: 'strictSemverCompatibility',
          label: 'Strict Semver Checks',
          type: 'boolean',
          description: 'Flag SDK package entries that do not match the platform major version.',
          defaultValue: true,
        },
        {
          key: 'verifyZeroRuntimeDeps',
          label: 'Verify Zero Runtime Deps',
          type: 'boolean',
          description: 'Ensure internal SDK contracts remain free of external runtime dependencies.',
          defaultValue: true,
        },
      ],
      defaultConfig: { strictSemverCompatibility: true, verifyZeroRuntimeDeps: true },
      navSection: { group: 'Ecosystem', viewId: 'sdk-packages', label: 'SDK Packages', order: 30 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:package-manager', { ready: true });
    },
    healthCheck: () => healthy('package-manager', 'SDK workspace catalog and contract inspector ready.'),
  },
  {
    manifest: {
      id: 'marketplace',
      name: 'Agent Marketplace',
      description: 'Controlled extension catalog for templates and tool packs with permission auditing.',
      icon: 'Store',
      version: AI_PLATFORM_VERSION,
      category: 'Ecosystem',
      compatiblePlatformVersion: AI_PLATFORM_VERSION,
      dependencies: ['agent-core', 'agent-security'],
      permissions: ['ai:marketplace:install'],
      configSchema: [
        {
          key: 'requireVerifiedTemplates',
          label: 'Require Verified Extensions',
          type: 'boolean',
          description: 'Restrict one-click template imports to verified extensions.',
          defaultValue: true,
        },
      ],
      defaultConfig: { requireVerifiedTemplates: true },
      navSection: { group: 'Ecosystem', viewId: 'marketplace', label: 'Marketplace', order: 40 },
    },
    onActivate: (ctx) => {
      ctx.registerService('ai:marketplace', { ready: true });
    },
    healthCheck: () => healthy('marketplace', 'Extension permission audit catalog ready.'),
  },
];

export const AI_PLATFORM_MODULES: readonly AiModuleDefinition[] = Object.freeze(RAW_AI_PLATFORM_MODULES);
