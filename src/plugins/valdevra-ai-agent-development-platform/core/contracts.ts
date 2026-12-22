export type AiModuleCategory =
  | 'Core'
  | 'Development'
  | 'Orchestration'
  | 'Resources'
  | 'Automation'
  | 'Operations'
  | 'Ecosystem'
  | 'Governance';

export type AiModuleLifecycleState =
  | 'inactive'
  | 'activating'
  | 'active'
  | 'deactivating'
  | 'error';

export type AiModuleHealthStatus = 'healthy' | 'degraded' | 'unavailable' | 'inactive';

export interface AiModuleHealthReport {
  moduleId: string;
  status: AiModuleHealthStatus;
  summary: string;
  checkedAt: string;
  details?: Record<string, string | number | boolean>;
}

export interface AiModuleConfigField {
  key: string;
  label: string;
  type: 'boolean' | 'number' | 'string' | 'select';
  description: string;
  options?: string[];
  defaultValue: boolean | number | string;
}

export interface AiModuleManifest {
  id: string;
  name: string;
  description: string;
  icon: string;
  version: string;
  category: AiModuleCategory;
  compatiblePlatformVersion: string;
  dependencies: readonly string[];
  permissions: readonly string[];
  mandatory?: boolean;
  configSchema: readonly AiModuleConfigField[];
  defaultConfig: Record<string, boolean | number | string>;
  navSection?: {
    group: 'Overview' | 'Development' | 'Resources' | 'Operations' | 'Ecosystem' | 'Administration';
    viewId: AiPlatformViewId;
    label: string;
    order: number;
  };
}

export interface AiModuleRuntimeContext {
  moduleId: string;
  getConfig: () => Record<string, boolean | number | string>;
  registerService: <T>(key: string, implementation: T) => void;
  getService: <T>(key: string) => T | undefined;
  emit: (event: string, payload?: unknown) => void;
  on: (event: string, handler: (event: AiEventEnvelope) => void) => () => void;
}

export interface AiModuleDefinition {
  manifest: AiModuleManifest;
  onActivate?: (ctx: AiModuleRuntimeContext) => void | Promise<void>;
  onDeactivate?: (ctx: AiModuleRuntimeContext) => void | Promise<void>;
  healthCheck?: (ctx: AiModuleRuntimeContext) => AiModuleHealthReport | Promise<AiModuleHealthReport>;
}

export interface AiModuleStateRecord {
  moduleId: string;
  state: AiModuleLifecycleState;
  enabled: boolean;
  version: string;
  config: Record<string, boolean | number | string>;
  lastActivatedAt?: string;
  lastUpdatedAt: string;
  lastError?: string;
  lastHealth?: AiModuleHealthReport;
}

export interface AiEventEnvelope {
  id: string;
  type: string;
  timestamp: string;
  source: string;
  payload?: unknown;
}

export type AiPlatformViewId =
  | 'dashboard'
  | 'health'
  | 'activity'
  | 'projects'
  | 'agent-studio'
  | 'agent-manager'
  | 'agent-teams'
  | 'workflow-studio'
  | 'planning'
  | 'developer-workspace'
  | 'model-hub'
  | 'tool-hub'
  | 'memory'
  | 'knowledge'
  | 'artifacts'
  | 'automations'
  | 'browser-automation'
  | 'computer-automation'
  | 'executions'
  | 'evaluations'
  | 'observability'
  | 'deployments'
  | 'mcp'
  | 'a2a'
  | 'sdk-packages'
  | 'marketplace'
  | 'security'
  | 'permissions'
  | 'storage'
  | 'module-manager'
  | 'settings';

export type ExecutionState =
  | 'created'
  | 'validating'
  | 'queued'
  | 'running'
  | 'waiting'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'timed_out';

export const ALLOWED_EXECUTION_TRANSITIONS: Record<ExecutionState, readonly ExecutionState[]> = {
  created: ['validating', 'cancelled'],
  validating: ['queued', 'failed', 'cancelled'],
  queued: ['running', 'cancelled', 'failed'],
  running: ['waiting', 'paused', 'completed', 'failed', 'cancelled', 'timed_out'],
  waiting: ['running', 'paused', 'cancelled', 'timed_out', 'failed'],
  paused: ['running', 'cancelled'],
  completed: [],
  failed: [],
  cancelled: [],
  timed_out: [],
};

export interface AgentModelConfig {
  providerId: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
}

export interface AgentDefinition {
  id: string;
  name: string;
  slug: string;
  role: string;
  goal: string;
  instructions: string;
  constraints: string[];
  model: AgentModelConfig;
  toolIds: string[];
  memoryScope: MemoryScope | 'none';
  knowledgeBaseIds: string[];
  inputSchema: string;
  outputSchema: string;
  tags: string[];
  version: number;
  status: 'draft' | 'published' | 'archived';
  requireApproval: boolean;
  timeoutMs: number;
  maxSteps: number;
  createdAt: string;
  updatedAt: string;
  history: Array<{ version: number; updatedAt: string; note: string }>;
}

export interface ExecutionStep {
  id: string;
  name: string;
  kind: 'validation' | 'tool' | 'model' | 'condition' | 'transform' | 'handoff' | 'approval' | 'output';
  status: 'completed' | 'failed' | 'skipped' | 'waiting';
  startedAt: string;
  durationMs: number;
  inputSummary?: string;
  outputSummary?: string;
  error?: string;
}

export interface ExecutionRecord {
  id: string;
  correlationId: string;
  traceId: string;
  targetType: 'agent' | 'team' | 'workflow' | 'tool';
  targetId: string;
  targetName: string;
  state: ExecutionState;
  stateHistory: Array<{ state: ExecutionState; timestamp: string; note?: string }>;
  input: string;
  output?: string;
  error?: string;
  steps: ExecutionStep[];
  tokensUsed: number;
  estimatedCostUsd: number;
  durationMs: number;
  startedAt: string;
  finishedAt?: string;
  providerMode: 'native-tools' | 'external-adapter';
}

export interface ToolParameterSpec {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'json';
  required: boolean;
  description: string;
  defaultValue?: string;
}

export interface ToolContract {
  id: string;
  name: string;
  description: string;
  category: 'cms' | 'utility' | 'knowledge' | 'http' | 'custom';
  kind: 'builtin' | 'custom-template' | 'http-spec';
  parameters: ToolParameterSpec[];
  permissions: string[];
  timeoutMs: number;
  retryCount: number;
  requireApproval: boolean;
  endpointUrl?: string;
  templateOutput?: string;
  enabled: boolean;
  createdAt: string;
}

export interface ToolExecutionResult {
  toolId: string;
  ok: boolean;
  output: unknown;
  error?: string;
  durationMs: number;
}

export type ModelProviderType =
  | 'openai'
  | 'openai-compatible'
  | 'gemini'
  | 'vertex-ai'
  | 'anthropic'
  | 'azure-openai'
  | 'aws-bedrock'
  | 'ollama'
  | 'custom-http';

export interface ModelProviderConfig {
  id: string;
  name: string;
  type: ModelProviderType;
  baseUrl: string;
  envSecretRef: string;
  models: string[];
  capabilities: ('chat' | 'streaming' | 'structured-output' | 'embeddings' | 'vision' | 'tools')[];
  status: 'unconfigured' | 'env-ref-set' | 'error';
  enabled: boolean;
  notes?: string;
  lastCheckedAt?: string;
}

export type WorkflowNodeType =
  | 'input'
  | 'agent'
  | 'tool'
  | 'condition'
  | 'transform'
  | 'delay'
  | 'approval'
  | 'output';

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  label: string;
  config: Record<string, string | number | boolean>;
  x: number;
  y: number;
}

export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
  condition?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  version: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  status: 'draft' | 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface AgentTeamDefinition {
  id: string;
  name: string;
  description: string;
  strategy: 'sequential' | 'parallel' | 'supervisor';
  supervisorAgentId?: string;
  memberAgentIds: string[];
  maxDelegationDepth: number;
  sharedMemory: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MemoryScope = 'working' | 'session' | 'episodic' | 'semantic' | 'procedural';

export interface MemoryEntry {
  id: string;
  scope: MemoryScope;
  namespace: string;
  key: string;
  value: string;
  tags: string[];
  createdAt: string;
  expiresAt?: string;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  index: number;
  text: string;
  tokens: string[];
}

export interface KnowledgeDocument {
  id: string;
  baseId: string;
  title: string;
  source: string;
  content: string;
  version: number;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  chunkSize: number;
  chunkOverlap: number;
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeSearchResult {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  excerpt: string;
  score: number;
  chunkIndex: number;
}

export interface PlanTask {
  id: string;
  title: string;
  dependsOn: string[];
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  assignedAgentId?: string;
  decisionNote?: string;
}

export interface ExecutionPlan {
  id: string;
  goal: string;
  tasks: PlanTask[];
  createdAt: string;
  updatedAt: string;
}

export interface ArtifactRecord {
  id: string;
  name: string;
  kind: 'document' | 'code' | 'report' | 'json' | 'log';
  content: string;
  mimeType: string;
  version: number;
  sourceExecutionId?: string;
  sizeBytes: number;
  createdAt: string;
}

export interface EvaluationAssertion {
  type: 'contains' | 'equals' | 'regex' | 'json_valid' | 'max_latency_ms';
  expected: string;
}

export interface EvaluationCase {
  id: string;
  name: string;
  input: string;
  assertion: EvaluationAssertion;
}

export interface EvaluationSuite {
  id: string;
  name: string;
  description: string;
  targetType: 'agent' | 'tool';
  targetId: string;
  cases: EvaluationCase[];
  createdAt: string;
}

export interface EvaluationRunResult {
  id: string;
  suiteId: string;
  suiteName: string;
  passed: number;
  failed: number;
  total: number;
  scorePercent: number;
  durationMs: number;
  ranAt: string;
  caseResults: Array<{
    caseId: string;
    name: string;
    passed: boolean;
    actualSummary: string;
    durationMs: number;
    reason?: string;
  }>;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  outcome: 'allowed' | 'blocked' | 'info' | 'error';
  detail: string;
}

export interface ApprovalRequest {
  id: string;
  title: string;
  targetType: 'tool' | 'agent' | 'workflow' | 'deployment';
  targetId: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: 'manual' | 'schedule' | 'webhook' | 'cms-event';
  scheduleOrEvent: string;
  targetType: 'agent' | 'workflow';
  targetId: string;
  inputPayload: string;
  enabled: boolean;
  lastRunAt?: string;
  createdAt: string;
}

export interface DeploymentTarget {
  id: string;
  name: string;
  environment: 'cms-hosted' | 'nodejs' | 'docker' | 'kubernetes' | 'serverless' | 'remote-worker';
  targetAgentOrWorkflowId: string;
  endpointHint: string;
  status: 'configured' | 'exported' | 'paused';
  version: string;
  createdAt: string;
  lastExportedAt?: string;
}

export interface McpServerConfig {
  id: string;
  name: string;
  transport: 'stdio' | 'sse' | 'streamable-http';
  endpointOrCommand: string;
  authEnvRef: string;
  status: 'unverified' | 'configured' | 'disabled';
  declaredTools: string[];
  createdAt: string;
}

export interface A2aPeerConfig {
  id: string;
  name: string;
  agentCardUrl: string;
  capabilities: string[];
  authEnvRef: string;
  status: 'unverified' | 'configured' | 'disabled';
  createdAt: string;
}

export interface WorkspaceFile {
  path: string;
  language: 'typescript' | 'json' | 'markdown' | 'yaml';
  content: string;
  updatedAt: string;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  files: WorkspaceFile[];
  createdAt: string;
  updatedAt: string;
}

export interface SdkPackageRecord {
  name: string;
  version: string;
  category: 'core' | 'orchestration' | 'adapters' | 'tooling';
  zeroRuntimeDeps: boolean;
  description: string;
  status: 'planned' | 'contract-ready' | 'bundled';
}

export interface MarketplaceExtension {
  id: string;
  name: string;
  kind: 'agent-template' | 'tool-pack' | 'workflow-template';
  version: string;
  author: string;
  description: string;
  permissions: string[];
  verified: boolean;
  installed: boolean;
}

export interface AiPlatformState {
  schemaVersion: number;
  moduleStates: Record<string, AiModuleStateRecord>;
  agents: AgentDefinition[];
  teams: AgentTeamDefinition[];
  workflows: WorkflowDefinition[];
  providers: ModelProviderConfig[];
  tools: ToolContract[];
  executions: ExecutionRecord[];
  memory: MemoryEntry[];
  knowledgeBases: KnowledgeBase[];
  plans: ExecutionPlan[];
  artifacts: ArtifactRecord[];
  evaluationSuites: EvaluationSuite[];
  evaluationResults: EvaluationRunResult[];
  auditEvents: AuditEvent[];
  approvals: ApprovalRequest[];
  automations: AutomationRule[];
  deployments: DeploymentTarget[];
  mcpServers: McpServerConfig[];
  a2aPeers: A2aPeerConfig[];
  projects: WorkspaceProject[];
  marketplace: MarketplaceExtension[];
}
