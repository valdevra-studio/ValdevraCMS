import type { ComputeBackendKind, ComputeDiagnosticsSnapshot, HardwareDeviceInfo } from '@/src/valdevra/compute';

export type WebAiModuleGroup =
  | 'A — AI infrastructure'
  | 'B — Web engineering intelligence'
  | 'C — Application generation'
  | 'D — Training and knowledge'
  | 'E — Quality and security'
  | 'F — Administration and operations';

export type WebAiModuleStatus = 'active' | 'degraded' | 'disabled' | 'error';

export type WebAiExtractionReadiness = 'ready' | 'adapter-needed' | 'core-bound';

export interface WebAiLogicalModule {
  id: string;
  order: number;
  group: WebAiModuleGroup;
  name: string;
  version: string;
  responsibility: string;
  publicContract: string;
  dependencies: string[];
  permissions: string[];
  optional: boolean;
  extractionReadiness: WebAiExtractionReadiness;
  status: WebAiModuleStatus;
  lastError?: string;
}

export type WebAiModelKind =
  | 'builtin-deterministic-planner'
  | 'local-loopback-ollama'
  | 'local-loopback-openai'
  | 'catalog-spec';

export type WebAiModelStatus =
  | 'loaded'
  | 'unloaded'
  | 'configured'
  | 'spec-only'
  | 'unavailable'
  | 'error';

export interface WebAiModelProfile {
  id: string;
  name: string;
  version: string;
  kind: WebAiModelKind;
  architecture: string;
  format: string;
  quantization: string;
  parameterEstimate: string;
  contextWindowTokens: number;
  maxOutputTokens: number;
  estimatedRamMb: number;
  recommendedBackend: ComputeBackendKind;
  status: WebAiModelStatus;
  streaming: boolean;
  toolCalling: boolean;
  structuredOutput: boolean;
  endpointUrl?: string;
  checksumSha256?: string;
  checksumVerified: boolean;
  specializations: string[];
  honestCapabilityNote: string;
  lastLatencyMs?: number;
  lastHealthCheckAt?: string;
}

export interface WebAiSessionMessage {
  id: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  tokens: number;
  modelId?: string;
  createdAt: string;
}

export interface WebAiSession {
  id: string;
  projectId: string;
  title: string;
  modelId: string;
  maxContextTokens: number;
  usedContextTokens: number;
  estimatedKvCacheKb: number;
  messages: WebAiSessionMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface WebAiInferenceRequest {
  projectId: string;
  sessionId?: string;
  modelId?: string;
  prompt: string;
  systemInstruction?: string;
  maxOutputTokens?: number;
  taskKind?: 'architecture' | 'frontend' | 'backend' | 'database' | 'api' | 'plugin' | 'theme' | 'debug' | 'security' | 'review' | 'general';
}

export interface WebAiInferenceResult {
  requestId: string;
  sessionId: string;
  modelId: string;
  modelKind: WebAiModelKind;
  executionMode: 'deterministic-local' | 'loopback-http';
  text: string;
  inputTokens: number;
  outputTokens: number;
  redactedSecretsCount: number;
  estimatedKvCacheKb: number;
  durationMs: number;
  warnings: string[];
  createdAt: string;
}

export interface WebAiDatasetRecord {
  id: string;
  name: string;
  source: 'curated-public' | 'valdevra-docs' | 'project-code';
  license: string;
  projectId?: string;
  trainingConsent: boolean;
  recordCount: number;
  tokenEstimate: number;
  status: 'ready' | 'blocked-no-consent' | 'validating';
  createdAt: string;
}

export interface WebAiTrainingJob {
  id: string;
  name: string;
  method: 'sft' | 'lora' | 'qlora';
  baseModelId: string;
  datasetId: string;
  status: 'queued' | 'planned' | 'blocked' | 'completed' | 'cancelled';
  versionTag: string;
  checkpointId?: string;
  notes: string;
  createdAt: string;
}

export interface WebAiEvaluationBenchmark {
  id: string;
  modelId: string;
  suite: string;
  score: number;
  maxScore: number;
  status: 'verified' | 'failed' | 'skipped' | 'untested';
  details: string;
  executedAt: string;
}

export type ComponentOwnership = 'owned' | 'external-reference' | 'adapted';

export type ReuseDecision = 'REUSE' | 'CONFIGURE' | 'EXTEND' | 'ADAPT' | 'IMPROVE' | 'CREATE';

export type DistributionTarget =
  | 'internal-package'
  | 'global-package'
  | 'independent-plugin'
  | 'companion-plugin'
  | 'integration-adapter'
  | 'theme'
  | 'dev-tool'
  | 'ai-agent'
  | 'specialized-service';

export interface RegistryComponentRecord {
  id: string;
  name: string;
  version: string;
  kind: 'plugin' | 'package' | 'module' | 'adapter' | 'theme' | 'agent' | 'service';
  scope: 'global' | 'master' | 'project';
  ownership: ComponentOwnership;
  ownerId: string;
  category: string;
  description: string;
  dependencies: string[];
  permissions: string[];
  publicApi: string;
  validationStatus: 'verified' | 'warning' | 'failed' | 'untested';
  publicationStatus: 'private' | 'requested' | 'approved' | 'published';
  target?: DistributionTarget;
  compatibleWithValdevraApi: string;
  projectId?: string;
  updatedAt: string;
}

export interface ReuseRecommendation {
  query: string;
  decision: ReuseDecision;
  confidence: number;
  rationale: string;
  matchedComponents: Array<{
    id: string;
    name: string;
    scope: 'global' | 'master' | 'project';
    ownership: ComponentOwnership;
    matchReason: string;
  }>;
  nextSteps: string[];
}

export interface GeneratedComponentArtifact {
  id: string;
  name: string;
  target: DistributionTarget;
  version: string;
  ownerMasterPluginId: string;
  description: string;
  steps: Array<{
    step: number;
    name: string;
    status: 'verified' | 'warning' | 'failed';
    detail: string;
  }>;
  files: Array<{
    path: string;
    content: string;
  }>;
  dependencies: string[];
  permissions: string[];
  securityFindings: WebAiSecurityFinding[];
  validationStatus: 'verified' | 'warning' | 'failed';
  registeredInMaster: boolean;
  publicationRequested: boolean;
  createdAt: string;
}

export interface WebAiSpecialistAgent {
  id: string;
  name: string;
  domain: string;
  responsibility: string;
  permissions: string[];
  status: 'idle' | 'assigned' | 'running' | 'awaiting-approval' | 'completed';
  activeTask?: string;
  executionBudgetTokens: number;
}

export interface WebAiWorkflowStep {
  step: number;
  name: string;
  agentId: string;
  status: 'pending' | 'running' | 'awaiting-approval' | 'completed' | 'skipped' | 'failed' | 'cancelled';
  requiresApproval: boolean;
  detail: string;
  durationMs: number;
}

export interface WebAiWorkflowRun {
  id: string;
  projectId: string;
  request: string;
  status: 'running' | 'awaiting-approval' | 'completed' | 'cancelled' | 'failed' | 'rolled-back';
  currentStep: number;
  steps: WebAiWorkflowStep[];
  conflictsDetected: string[];
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface WebAiProjectKnowledgeEntry {
  id: string;
  projectId: string;
  title: string;
  kind: 'architecture' | 'convention' | 'api' | 'schema' | 'plugin' | 'note';
  content: string;
  trainingConsent: false;
  updatedAt: string;
}

export interface WebAiProjectAnalysisReport {
  projectId: string;
  analyzedAt: string;
  framework: string;
  databaseTarget: 'postgresql' | 'firestore' | 'mixed' | 'unconfigured';
  detectedPlugins: string[];
  detectedPackagesCount: number;
  recommendedReuses: ReuseRecommendation[];
  architectureSummary: string;
  implementationOrder: string[];
  schemaGuidance: string[];
  apiContractNotes: string[];
  risks: string[];
}

export interface WebAiSecurityFinding {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category: 'secret' | 'xss' | 'injection' | 'permission' | 'eval' | 'ssrf' | 'supply-chain';
  location: string;
  message: string;
  recommendation: string;
}

export interface WebAiProductionCheck {
  id: string;
  area: string;
  check: string;
  status: 'verified' | 'failed' | 'skipped' | 'untested';
  detail: string;
}

export interface WebAiAuditEntry {
  id: string;
  scope: 'studio' | 'project';
  projectId?: string;
  actorId: string;
  action: string;
  outcome: 'allowed' | 'blocked' | 'approval-required' | 'error';
  detail: string;
  timestamp: string;
}

export interface WebAiKnowledgeSnapshot {
  entries: WebAiProjectKnowledgeEntry[];
  analysis: WebAiProjectAnalysisReport | null;
}

export interface WebAiOverviewSnapshot {
  scope: 'studio' | 'project';
  projectId: string;
  version: string;
  modules: WebAiLogicalModule[];
  models: WebAiModelProfile[];
  sessions: WebAiSession[];
  datasets: WebAiDatasetRecord[];
  trainingJobs: WebAiTrainingJob[];
  evaluations: WebAiEvaluationBenchmark[];
  globalRegistry: RegistryComponentRecord[];
  masterRegistry: RegistryComponentRecord[];
  projectRegistry: RegistryComponentRecord[];
  generatedArtifacts: GeneratedComponentArtifact[];
  agents: WebAiSpecialistAgent[];
  workflows: WebAiWorkflowRun[];
  knowledge: WebAiKnowledgeSnapshot;
  securityFindings: WebAiSecurityFinding[];
  productionChecks: WebAiProductionCheck[];
  audits: WebAiAuditEntry[];
  compute: ComputeDiagnosticsSnapshot;
  hardware: HardwareDeviceInfo[];
  permissionsSummary: {
    projectIsolated: boolean;
    trainingDefaultOptIn: false;
    webgpuEnabled: false;
    secretRedactionEnabled: boolean;
    approvalGateEnabled: boolean;
  };
}
