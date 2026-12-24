export type EngineeringCapabilityId =
  | 'engineering.core'
  | 'engineering.code-generation'
  | 'engineering.code-completion'
  | 'engineering.project-intelligence'
  | 'engineering.debugging'
  | 'engineering.code-explanation'
  | 'engineering.refactoring'
  | 'engineering.testing'
  | 'engineering.documentation'
  | 'engineering.architecture'
  | 'engineering.code-review'
  | 'engineering.nl-engineering'
  | 'engineering.scaffolding'
  | 'engineering.build'
  | 'engineering.git'
  | 'engineering.security'
  | 'engineering.database'
  | 'engineering.api'
  | 'engineering.ui'
  | 'engineering.deployment'
  | 'engineering.memory'
  | 'engineering.observability'
  | 'engineering.automation'
  | 'engineering.quality-gates';

export interface EngineeringModuleSpec {
  id: string;
  name: string;
  version: string;
  category: 'core' | 'intelligence' | 'generation' | 'quality' | 'infrastructure' | 'governance';
  capability: EngineeringCapabilityId;
  description: string;
  dependencies: string[];
  required: boolean;
  defaultEnabled: boolean;
  permissions: string[];
  events: string[];
}

export interface EngineeringModuleState {
  id: string;
  enabled: boolean;
  health: 'healthy' | 'degraded' | 'disabled';
  config: Record<string, string | boolean>;
  lastCheckedAt: string;
}

export interface EngineeringAgentSpec {
  id: string;
  role: string;
  name: string;
  description: string;
  model: string;
  tools: string[];
  permissions: string[];
  status: 'idle' | 'running' | 'awaiting-approval' | 'completed' | 'error';
  lastTask?: string;
}

export interface ProjectFileEntry {
  path: string;
  language: 'typescript' | 'tsx' | 'json' | 'markdown' | 'sql' | 'css';
  content: string;
  updatedAt: string;
  modifiedBy: string;
}

export interface PipelineStageState {
  stage: number;
  title: string;
  agentId: string;
  status: 'pending' | 'running' | 'awaiting-approval' | 'completed' | 'failed';
  summary: string;
  outputArtifacts: string[];
  durationMs: number;
}

export interface PendingDiffChange {
  id: string;
  title: string;
  reason: string;
  risk: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
  filePath: string;
  before: string;
  after: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface SecurityFinding {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'info';
  kind: 'secret' | 'prompt-injection' | 'unsafe-exec' | 'unsafe-html';
  filePath: string;
  line: number;
  message: string;
}

export interface TestSuiteResult {
  id: string;
  suite: string;
  status: 'pass' | 'fail';
  detail: string;
  durationMs: number;
}

export interface DebugIncident {
  id: string;
  title: string;
  filePath: string;
  stackTrace: string;
  explanation: string;
  suggestedPatchBefore: string;
  suggestedPatchAfter: string;
  status: 'open' | 'patched' | 'verified';
  createdAt: string;
}

export interface GitCommitRecord {
  id: string;
  branch: string;
  message: string;
  author: string;
  filesChanged: number;
  createdAt: string;
  snapshotFiles: ProjectFileEntry[];
}

export interface WorkflowRunRecord {
  id: string;
  prompt: string;
  status: 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';
  currentStage: number;
  stages: PipelineStageState[];
  totalTokens: number;
  estimatedCostUsd: number;
  startedAt: string;
  completedAt?: string;
}

export interface AuditEventEntry {
  id: string;
  projectId: string;
  actorId: string;
  action: string;
  outcome: 'allowed' | 'denied' | 'approval-required' | 'error';
  detail: string;
  timestamp: string;
}

export interface ProjectWorkspaceState {
  projectId: string;
  projectName: string;
  frameworkTarget: 'valdevra-js' | 'react-typescript';
  databaseProvider: 'postgresql' | 'firestore';
  activeBranch: string;
  files: ProjectFileEntry[];
  commits: GitCommitRecord[];
  workflows: WorkflowRunRecord[];
  pendingDiffs: PendingDiffChange[];
  findings: SecurityFinding[];
  tests: TestSuiteResult[];
  incidents: DebugIncident[];
  audits: AuditEventEntry[];
  terminalOutput: Array<{ command: string; output: string; ok: boolean; at: string }>;
  memoryNotes: Array<{ id: string; text: string; createdAt: string }>;
  apiSpecs: Array<{ method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: string; authRequired: boolean; summary: string }>;
  dbTables: Array<{ name: string; engine: 'postgresql' | 'firestore'; columns: string[] }>;
  deploymentPreviewReady: boolean;
  lastBuildOk: boolean | null;
  lastBuildSummary: string;
  updatedAt: string;
}

export interface EngineeringMasterSnapshot {
  contractVersion: string;
  activeProjectId: string;
  aiPlatformConnected: boolean;
  modules: EngineeringModuleState[];
  catalog: readonly EngineeringModuleSpec[];
  agents: EngineeringAgentSpec[];
  capabilities: Array<{ id: EngineeringCapabilityId; moduleId: string; available: boolean }>;
  workspace: ProjectWorkspaceState;
  projectIds: string[];
  updatedAt: string;
}
